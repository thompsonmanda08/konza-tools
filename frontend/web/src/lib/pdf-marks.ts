import type { PDFImage, PDFPage } from '@cantoo/pdf-lib';

import { fillFields, prepareFields } from '@/lib/pdf-fields';
import { embedFont } from '@/lib/pdf-font';
import { checkCharacters, FormProblem, printable } from '@/lib/pdf-text';

/** In points, from the top left of the page as shown. Pages count from 1. */
type Place = { id: number; page: number; left: number; top: number };

/** A filled SVG path in a box of this size. */
export type Shape = { path: string; width: number; height: number };

export type ShapeMark = Place & { kind: 'shape'; shape: Shape; scale: number };

/** A PNG. The page shows through its white parts. */
export type PictureMark = Place & {
  kind: 'picture';
  picture: Blob;
  width: number;
  height: number;
};

/** The first baseline is `size` below `top`. */
export type TextMark = Place & {
  kind: 'text';
  text: string;
  size: number;
  /** Extra points between letters, for forms with a box for each letter. */
  spacing: number;
};

export type Mark = ShapeMark | PictureMark | TextMark;

export const LINE_HEIGHT = 1.2;

/** The ink on the paper, not a color of our screens. */
export const inks = { black: [0, 0, 0], blue: [0.08, 0.2, 0.65] };

export type Ink = keyof typeof inks;

export type Changes = {
  marks: Mark[];
  ink: Ink;
  /** New values of the form's own fields, by name. */
  values: Record<string, string>;
  /** Extra turn of a page: 90, 180 or 270. */
  turns: Record<number, number>;
  removed: number[];
};

export const tick: Shape = {
  path: 'M0 7.6L2 5.4L5.2 8.6L12.2 0L14 1.5L5.4 12Z',
  width: 14,
  height: 12,
};

type Box = { x: number; y: number; width: number; height: number };

/** The part of the paper that is shown. */
function visible(page: PDFPage): Box {
  const [crop, paper] = [page.getCropBox(), page.getMediaBox()];
  const x = Math.max(crop.x, paper.x);
  const y = Math.max(crop.y, paper.y);

  return {
    x,
    y,
    width: Math.min(crop.x + crop.width, paper.x + paper.width) - x,
    height: Math.min(crop.y + crop.height, paper.y + paper.height) - y,
  };
}

/** From the page as shown to the PDF's own directions, which start below. */
function toPaper(box: Box, turn: number, left: number, top: number) {
  if (turn === 90) return { x: box.x + top, y: box.y + left };
  if (turn === 180) return { x: box.x + box.width - left, y: box.y + top };
  if (turn === 270) {
    return { x: box.x + box.width - top, y: box.y + box.height - left };
  }

  return { x: box.x + left, y: box.y + box.height - top };
}

const turnOf = (page: PDFPage) =>
  ((page.getRotation().angle % 360) + 360) % 360;

/**
 * Writes the changes into the PDF. A form can still be filled in afterwards,
 * unless a mark lies on a field, a page is gone or the file was locked: then
 * its fields become plain page content, and `isFlattened` is true.
 */
export async function saveChanges(
  file: Blob,
  { marks, ink, values, turns, removed }: Changes,
  password?: string,
): Promise<{ blob: Blob; pages: number; isFlattened: boolean }> {
  const {
    BlendMode,
    degrees,
    EncryptedPDFError,
    PDFArray,
    PDFDict,
    PDFDocument,
    PDFName,
    rgb,
  } = await import('@cantoo/pdf-lib');
  const bytes = await file.arrayBuffer();
  let isLocked = false;
  // An open document no longer says that it was locked
  const pdf = await PDFDocument.load(bytes).catch((reason) => {
    if (!(reason instanceof EncryptedPDFError)) throw reason;
    isLocked = true;

    return PDFDocument.load(bytes, { password: password ?? '' });
  });
  const kept = pdf.getPageIndices().filter((i) => !removed.includes(i + 1));

  if (kept.length === 0) throw new FormProblem('Keep at least one page.');

  const shown = marks.filter(({ page }) => kept.includes(page - 1));
  const texts = shown.flatMap((mark) =>
    mark.kind === 'text' ? [printable(mark.text)] : [],
  );
  const hasValues = Object.keys(values).length > 0;
  const font = texts.length > 0 || hasValues ? await embedFont(pdf) : null;

  if (font) {
    checkCharacters(font, texts);
    await fillFields(
      pdf,
      values,
      font,
      kept.map((index) => pdf.getPage(index)),
    );
  }

  for (const [page, turn] of Object.entries(turns)) {
    const target = pdf.getPage(Number(page) - 1);

    target.setRotation(degrees((turnOf(target) + turn) % 360));
  }

  const sizeOf = (mark: Mark) => {
    if (mark.kind === 'picture') return mark;
    if (mark.kind === 'shape') {
      return {
        width: mark.shape.width * mark.scale,
        height: mark.shape.height * mark.scale,
      };
    }
    const lines = printable(mark.text).split('\n');

    return {
      width: Math.max(
        ...lines.map(
          (line) =>
            font!.widthOfTextAtSize(line, mark.size) +
            line.length * mark.spacing,
        ),
      ),
      height: lines.length * mark.size * LINE_HEIGHT,
    };
  };

  /** A field draws its own background, which would hide the mark. */
  const liesOnField = (mark: Mark) => {
    const page = pdf.getPage(mark.page - 1);
    const { width, height } = sizeOf(mark);
    const at: [Box, number] = [visible(page), turnOf(page)];
    const one = toPaper(...at, mark.left, mark.top);
    const two = toPaper(...at, mark.left + width, mark.top + height);
    const annotations = page.node.Annots()?.asArray() ?? [];

    return annotations.some((reference) => {
      const annotation = pdf.context.lookup(reference);

      if (
        !(annotation instanceof PDFDict) ||
        annotation.lookup(PDFName.of('Subtype')) !== PDFName.of('Widget')
      ) {
        return false;
      }
      const field = annotation
        .lookup(PDFName.of('Rect'), PDFArray)
        .asRectangle();

      return (
        Math.min(one.x, two.x) < field.x + field.width &&
        Math.max(one.x, two.x) > field.x &&
        Math.min(one.y, two.y) < field.y + field.height &&
        Math.max(one.y, two.y) > field.y
      );
    });
  };

  // A page that is only taken off the list stays readable inside the file, and
  // some readers cannot open a locked file that was saved in place. So copy
  const mustCopy = removed.length > 0 || isLocked;
  const hasFields = pdf.getForm().getFields().length > 0;
  const isFlattened = hasFields && (mustCopy || shown.some(liesOnField));

  if (isFlattened) {
    await prepareFields(pdf, font ?? (await embedFont(pdf)));
    pdf.getForm().flatten({ updateFieldAppearances: false });
  }

  const color = rgb(...(inks[ink] as [number, number, number]));
  const pictures = new Map<Blob, PDFImage>();

  for (const mark of shown) {
    const page = pdf.getPage(mark.page - 1);
    const turn = turnOf(page);
    const at = (down: number) => ({
      ...toPaper(visible(page), turn, mark.left, mark.top + down),
      rotate: degrees(turn),
    });

    if (mark.kind === 'shape') {
      const { shape, scale } = mark;

      page.drawSvgPath(shape.path, { ...at(0), scale, color, borderWidth: 0 });
    } else if (mark.kind === 'text') {
      page.drawText(printable(mark.text), {
        ...at(mark.size),
        color,
        font: font!,
        size: mark.size,
        lineHeight: mark.size * LINE_HEIGHT,
        characterSpacing: mark.spacing,
      });
    } else {
      const { picture, width, height } = mark;

      if (!pictures.has(picture)) {
        pictures.set(picture, await pdf.embedPng(await picture.arrayBuffer()));
      }
      page.drawImage(pictures.get(picture)!, {
        ...at(height),
        width,
        height,
        blendMode: BlendMode.Multiply,
      });
    }
  }

  let result = pdf;

  if (mustCopy) {
    // Or a link to a deleted page would bring that page along
    for (const number of removed) {
      pdf.context.delete(pdf.getPage(number - 1).ref);
    }
    result = await PDFDocument.create();
    (await result.copyPages(pdf, kept)).forEach((page) => result.addPage(page));
    result.setTitle(pdf.getTitle() ?? '');
    if (password) {
      result.encrypt({
        userPassword: password,
        ownerPassword: password,
        permissions: {
          printing: 'highResolution',
          modifying: true,
          copying: true,
          annotating: true,
          fillingForms: true,
          contentAccessibility: true,
          documentAssembly: true,
        },
      });
    }
  }

  return {
    blob: new Blob(
      [(await result.save({ updateFieldAppearances: false })) as BlobPart],
      { type: 'application/pdf' },
    ),
    pages: kept.length,
    isFlattened,
  };
}
