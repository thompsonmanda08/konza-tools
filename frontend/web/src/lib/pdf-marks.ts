import type { PDFFont, PDFImage, PDFPage } from '@cantoo/pdf-lib';

import { fillFields, prepareFields } from '@/lib/pdf-fields';
import { embedFont, type Face, faceFor, plain } from '@/lib/pdf-font';
import {
  checkCharacters,
  FormProblem,
  notLoaded,
  printable,
} from '@/lib/pdf-text';

/** In points, from the top left of the page as shown. Pages count from 1. */
export type Place = { id: number; page: number; left: number; top: number };

/** A filled SVG path in a box of this size. */
export type Shape = { path: string; width: number; height: number };

/** Red, green and blue, from 0 to 1. */
export type Color = readonly [number, number, number];

export type ShapeMark = Place & {
  kind: 'shape';
  shape: Shape;
  scale: number;
  color: Color;
};

/** A PNG. The page shows through its white parts. */
export type PictureMark = Place & {
  kind: 'picture';
  picture: Blob;
  width: number;
  height: number;
};

export type Align = 'left' | 'center' | 'right';

/** The first baseline is `size` below `top`. */
export type TextMark = Place &
  Face & {
    kind: 'text';
    text: string;
    size: number;
    /** Extra points between letters, for forms with a box for each letter. */
    spacing: number;
    underline: boolean;
    /** Next to the widest line. */
    align: Align;
    color: Color;
  };

export type Mark = ShapeMark | PictureMark | TextMark;

export const LINE_HEIGHT = 1.2;

/** The ink on the paper, not a color of our screens. */
export const inks = {
  black: [0, 0, 0],
  blue: [0.08, 0.2, 0.65],
  red: [0.75, 0.1, 0.1],
  green: [0.05, 0.4, 0.15],
} satisfies Record<string, Color>;

/** For the screen. */
export const css = (color: Color) =>
  `rgb(${color.map((part) => part * 255).join(' ')})`;

/** Parts of the size: the line's height, and its distance to the baseline. */
export const UNDERLINE = { height: 0.05, gap: 0.075 };

export type Changes = {
  marks: Mark[];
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
  { marks, values, turns, removed }: Changes,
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
  } = await import('@cantoo/pdf-lib').catch(notLoaded);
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

  let shown = marks.filter(({ page }) => kept.includes(page - 1));
  const fonts = new Map<string, PDFFont>();
  const getFont = async (face: Face) => {
    const key = JSON.stringify(face);

    if (!fonts.has(key)) fonts.set(key, await embedFont(pdf, face));

    return fonts.get(key)!;
  };
  const texts = new Map<TextMark, { font: PDFFont; lines: string[] }>();

  for (const mark of shown) {
    if (mark.kind !== 'text') continue;
    texts.set(mark, {
      font: await getFont(faceFor(mark.text, mark)),
      lines: printable(mark.text).split('\n'),
    });
  }
  for (const font of fonts.values()) {
    checkCharacters(
      font,
      [...texts.values()].flatMap((text) =>
        text.font === font ? text.lines : [],
      ),
    );
  }
  if (Object.keys(values).length > 0) {
    await fillFields(
      pdf,
      values,
      await getFont(plain),
      kept.map((index) => pdf.getPage(index)),
    );
  }

  for (const [page, turn] of Object.entries(turns)) {
    const target = pdf.getPage(Number(page) - 1);

    target.setRotation(degrees((turnOf(target) + turn) % 360));
  }

  /** Letter by letter: with a whole line, Times counts them closer together. */
  const widthOf = (mark: TextMark, line: string) =>
    [...line].reduce(
      (sum, letter) =>
        sum +
        texts.get(mark)!.font.widthOfTextAtSize(letter, mark.size) +
        mark.spacing,
      0,
    );

  const sizeOf = (mark: Mark) => {
    if (mark.kind === 'picture') return mark;
    if (mark.kind === 'shape') {
      return {
        width: mark.shape.width * mark.scale,
        height: mark.shape.height * mark.scale,
      };
    }
    const { lines } = texts.get(mark)!;

    return {
      width: Math.max(...lines.map((line) => widthOf(mark, line))),
      height: lines.length * mark.size * LINE_HEIGHT,
    };
  };

  // The screen may have measured a text before its font was there
  shown = shown.map((mark) => {
    if (mark.kind !== 'text') return mark;
    const page = pdf.getPage(mark.page - 1);
    const paper = visible(page);
    const isSideways = turnOf(page) % 180 === 90;
    const right =
      (isSideways ? paper.height : paper.width) - sizeOf(mark).width;
    const bottom =
      (isSideways ? paper.width : paper.height) - sizeOf(mark).height;

    // The space after the last letter may go over the edge
    if (right + mark.spacing < 0 || bottom < 0) {
      throw new FormProblem(
        `This text is larger than the page: “${mark.text.trim().slice(0, 30)}…” Make it smaller, or put it on more lines.`,
      );
    }
    const inside = {
      ...mark,
      left: Math.max(0, Math.min(mark.left, right)),
      top: Math.max(0, Math.min(mark.top, bottom)),
    };

    texts.set(inside, texts.get(mark)!);

    return inside;
  });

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
    await prepareFields(pdf, await getFont(plain));
    pdf.getForm().flatten({ updateFieldAppearances: false });
  }

  const pictures = new Map<Blob, PDFImage>();

  for (const mark of shown) {
    const page = pdf.getPage(mark.page - 1);
    const turn = turnOf(page);
    const at = (down: number, along = 0) => ({
      ...toPaper(visible(page), turn, mark.left + along, mark.top + down),
      rotate: degrees(turn),
    });

    if (mark.kind === 'shape') {
      const { shape, scale } = mark;

      page.drawSvgPath(shape.path, {
        ...at(0),
        scale,
        color: rgb(...mark.color),
        borderWidth: 0,
      });
    } else if (mark.kind === 'text') {
      const { font, lines } = texts.get(mark)!;
      const { size, spacing, underline, align } = mark;
      const color = rgb(...mark.color);
      const room = sizeOf(mark).width;

      page.setFont(font);
      lines.forEach((line, index) => {
        if (!line) return;
        const width = widthOf(mark, line);
        const along =
          { left: 0, center: 0.5, right: 1 }[align] * (room - width);
        const baseline = size + index * size * LINE_HEIGHT;

        page.drawText(line, {
          ...at(baseline, along),
          color,
          size,
          characterSpacing: spacing,
        });
        if (underline) {
          page.drawRectangle({
            ...at(baseline + (UNDERLINE.gap + UNDERLINE.height) * size, along),
            color,
            width,
            height: UNDERLINE.height * size,
          });
        }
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
