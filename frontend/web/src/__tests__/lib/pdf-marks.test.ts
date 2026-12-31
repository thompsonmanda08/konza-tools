import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  decodePDFRawStream,
  degrees,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
} from '@cantoo/pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

import { plain } from '@/lib/pdf-font';
import {
  type Changes,
  inks,
  type Mark,
  saveChanges,
  type TextMark,
  tick,
} from '@/lib/pdf-marks';
import { FormProblem } from '@/lib/pdf-text';

const folder = path.resolve('node_modules/pdfjs-dist/standard_fonts');

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    async (url: string) =>
      new Response(readFileSync(path.join(folder, path.basename(url)))),
  );
});

const text = (words: string, more: Partial<TextMark> = {}): Mark => ({
  ...plain,
  id: 1,
  page: 1,
  kind: 'text',
  left: 100,
  top: 130,
  size: 20,
  spacing: 0,
  underline: false,
  align: 'left',
  color: inks.black,
  text: words,
  ...more,
});

const save = async (
  pdf: PDFDocument,
  changes: Partial<Changes>,
  password?: string,
) =>
  saveChanges(
    new Blob([(await pdf.save()) as BlobPart]),
    { marks: [], values: {}, turns: {}, removed: [], ...changes },
    password,
  );

const load = async (blob: Blob, password = '') =>
  PDFDocument.load(await blob.arrayBuffer(), { password });

/** Each piece of text on a page, and where a reader shows its baseline. */
async function read(blob: Blob, number = 1) {
  const task = pdfjs.getDocument({
    data: await blob.arrayBuffer(),
    verbosity: 0,
  });
  const page = await (await task.promise).getPage(number);
  const viewport = page.getViewport({ scale: 1 });
  const { items } = await page.getTextContent();
  const result = items.flatMap((item) => {
    if (!('str' in item) || !item.str.trim()) return [];
    const [x, y] = viewport.convertToViewportPoint(
      item.transform[4],
      item.transform[5],
    );

    return [{ text: item.str, x, y, width: item.width }];
  });

  await task.destroy();

  return result;
}

const middle = (item: { x: number; width: number }) => item.x + item.width / 2;

/** Where a reader shows each filled rectangle. */
async function underlines(blob: Blob) {
  const task = pdfjs.getDocument({
    data: await blob.arrayBuffer(),
    verbosity: 0,
  });
  const page = await (await task.promise).getPage(1);
  const viewport = page.getViewport({ scale: 1 });
  const { fnArray, argsArray } = await page.getOperatorList();
  let matrix = viewport.transform;
  const stack: number[][] = [];
  const result: { left: number; top: number; width: number; height: number }[] =
    [];

  fnArray.forEach((name, index) => {
    if (name === pdfjs.OPS.save) stack.push(matrix);
    if (name === pdfjs.OPS.restore) matrix = stack.pop()!;
    if (name === pdfjs.OPS.transform) {
      matrix = pdfjs.Util.transform(matrix, argsArray[index]);
    }
    if (name !== pdfjs.OPS.constructPath) return;
    const box = [...argsArray[index][2]] as number[];

    pdfjs.Util.applyTransform(box, matrix);
    pdfjs.Util.applyTransform(box, matrix, 2);
    const [x, y] = [
      [box[0], box[2]].sort((a, b) => a - b),
      [box[1], box[3]].sort((a, b) => a - b),
    ];

    result.push({
      left: x[0],
      top: y[0],
      width: x[1] - x[0],
      height: y[1] - y[0],
    });
  });
  await task.destroy();

  return result;
}

/** The names of the fonts in the file. */
const fontsIn = (pdf: PDFDocument) => [
  ...new Set(
    pdf.context
      .enumerateIndirectObjects()
      .flatMap(([, item]) =>
        item instanceof PDFDict &&
        item.get(PDFName.of('Type')) === PDFName.of('Font') &&
        item.get(PDFName.of('Subtype')) !== PDFName.of('CIDFontType2')
          ? [String(item.get(PDFName.of('BaseFont')))]
          : [],
      ),
  ),
];

/** Everything written in the file, whether a page still uses it or not. */
const inside = (pdf: PDFDocument) =>
  pdf.context
    .enumerateIndirectObjects()
    .map(([, item]) =>
      item instanceof PDFRawStream &&
      item.dict.get(PDFName.of('Subtype')) !== PDFName.of('Image')
        ? Buffer.from(decodePDFRawStream(item).decode()).toString('latin1')
        : '',
    )
    .join('\n');

const hex = (words: string) => Buffer.from(words).toString('hex').toUpperCase();

async function withField() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([400, 600]);
  const field = pdf.getForm().createTextField('name');

  field.setText('Mwila');
  field.addToPage(page, { x: 50, y: 400, width: 200, height: 40 });

  return pdf;
}

describe('saveChanges', () => {
  describe.each([
    ['cropped', [20, 30, 300, 500]],
    ['with a crop box larger than the paper', [-50, -50, 600, 800]],
  ] as const)('on a page %s', (_, crop) => {
    it.each([0, 90, 180, 270])('puts text right at turn %i', async (turn) => {
      const pdf = await PDFDocument.create();
      const page = pdf.addPage([400, 600]);

      page.setCropBox(crop[0], crop[1], crop[2], crop[3]);
      page.setRotation(degrees(turn));
      const { blob } = await save(pdf, { marks: [text('One\nTwo')] });
      const [one, two] = await read(blob);

      expect(one.text).toBe('One');
      expect(one.x).toBeCloseTo(100, 0);
      expect(one.y).toBeCloseTo(150, 0);
      expect(two.x).toBeCloseTo(100, 0);
      expect(two.y).toBeCloseTo(174, 0);
    });

    it.each([0, 90, 180, 270])(
      'centers and underlines at turn %i',
      async (turn) => {
        const pdf = await PDFDocument.create();
        const page = pdf.addPage([400, 600]);

        page.setCropBox(crop[0], crop[1], crop[2], crop[3]);
        page.setRotation(degrees(turn));
        const { blob } = await save(pdf, {
          marks: [
            text('Lusaka\nOne', {
              left: 60,
              align: 'center',
              underline: true,
            }),
          ],
        });
        const [first, second] = await read(blob);
        const lines = await underlines(blob);

        expect(first.x).toBeCloseTo(60, 0);
        expect(middle(second)).toBeCloseTo(middle(first), 0);
        for (const [index, words] of [first, second].entries()) {
          expect(lines[index].left).toBeCloseTo(words.x, 0);
          expect(lines[index].width).toBeCloseTo(words.width, 0);
          expect(lines[index].top).toBeCloseTo(words.y + 0.075 * 20, 1);
          expect(lines[index].height).toBeCloseTo(0.05 * 20, 1);
        }
      },
    );
  });

  it('counts the turn that the user adds', async () => {
    const pdf = await PDFDocument.create();

    pdf.addPage([400, 600]);
    const { blob } = await save(pdf, {
      turns: { 1: 90 },
      marks: [text('One')],
    });
    const [one] = await read(blob);

    expect((await load(blob)).getPage(0).getRotation().angle).toBe(90);
    expect([one.x, one.y].map(Math.round)).toEqual([100, 150]);
  });

  it('writes the letters of Zambian languages', async () => {
    const pdf = await PDFDocument.create();

    pdf.addPage();
    const { blob } = await save(pdf, { marks: [text("Ng'andu ŋ ŵ")] });

    expect((await read(blob)).map((item) => item.text).join('')).toMatch(
      /Ng'andu ?ŋ ?ŵ/,
    );
  });

  it('names letters it cannot write', async () => {
    const pdf = await PDFDocument.create();

    pdf.addPage();
    const result = save(pdf, { marks: [text('Chanda 你')] });

    await expect(result).rejects.toBeInstanceOf(FormProblem);
    await expect(result).rejects.toThrow('你');
  });

  it('gives each text its own color and font', async () => {
    const pdf = await PDFDocument.create();

    pdf.addPage();
    const { blob } = await save(pdf, {
      marks: [
        text('Paid', { bold: true, color: inks.red }),
        text('Due', { top: 200, color: inks.blue }),
      ],
    });
    const saved = await load(blob);
    const fonts = fontsIn(saved);

    expect(inside(saved)).toContain('0.75 0.1 0.1 rg');
    expect(inside(saved)).toContain('0.08 0.2 0.65 rg');
    expect(fonts).toHaveLength(2);
    expect(fonts.filter((name) => name.includes('Bold'))).toHaveLength(1);
  });

  it('writes serif text, unless Times lacks a letter', async () => {
    const pdf = await PDFDocument.create();
    const look = { serif: true, bold: true, italic: true };

    pdf.addPage();
    const western = await save(pdf, { marks: [text('Lusaka', look)] });
    const zambian = await save(pdf, { marks: [text('ŋoma', look)] });

    expect(fontsIn(await load(western.blob))).toEqual(['/Times-BoldItalic']);
    expect(fontsIn(await load(zambian.blob))).toEqual([
      expect.stringContaining('LiberationSans-BoldItalic'),
    ]);
    expect((await read(zambian.blob))[0].text).toBe('ŋoma');
  });

  it.each([
    ['right', 0, 0.5],
    ['right', 4, 4],
    ['center', 0, 0.5],
    ['center', 4, 4],
  ] as const)(
    'puts lines %s with %i points between letters',
    async (align, spacing, tolerance) => {
      // AV is where fonts move letters closer together
      for (const serif of [false, true]) {
        const pdf = await PDFDocument.create();

        pdf.addPage();
        const { blob } = await save(pdf, {
          marks: [text('AVAV\nPlot 12345', { align, spacing, serif })],
        });
        // Letters far apart are read as pieces, so take the ends of each line
        const items = await read(blob);
        const [one, two] = [...new Set(items.map(({ y }) => y))].map((y) => {
          const line = items.filter((item) => item.y === y);
          const end = line.at(-1)!;

          return { x: line[0].x, width: end.x + end.width - line[0].x };
        });
        const at = (line: typeof one) =>
          align === 'right' ? line.x + line.width : middle(line);

        expect(Math.abs(at(one) - at(two))).toBeLessThan(tolerance);
        expect(one.x).not.toBeCloseTo(two.x, 0);
      }
    },
  );

  it.each([0, 90])('keeps a text on the page at turn %i', async (turn) => {
    const pdf = await PDFDocument.create();

    pdf.addPage([400, 600]).setRotation(degrees(turn));
    const [width, height] = turn ? [600, 400] : [400, 600];
    const { blob } = await save(pdf, {
      marks: [text('Over the edge', { left: width - 20, top: height - 5 })],
    });
    const [words] = await read(blob);

    expect(words.x + words.width).toBeCloseTo(width, 0);
    expect(words.y).toBeCloseTo(height - 24 + 20, 0);
  });

  it('refuses a text that is larger than the page', async () => {
    const pdf = await PDFDocument.create();

    pdf.addPage([400, 600]);
    const result = save(pdf, { marks: [text('A long line '.repeat(9))] });

    await expect(result).rejects.toBeInstanceOf(FormProblem);
    await expect(result).rejects.toThrow('“A long line');
  });

  it('gives a tick its own color', async () => {
    const pdf = await PDFDocument.create();
    const shape = { id: 1, page: 1, kind: 'shape', shape: tick } as const;

    pdf.addPage();
    const { blob } = await save(pdf, {
      marks: [
        { ...shape, left: 10, top: 10, scale: 1, color: inks.black },
        { ...shape, left: 50, top: 10, scale: 1, color: inks.blue },
      ],
    });
    const saved = inside(await load(blob));

    expect(saved).toContain('0 0 0 rg');
    expect(saved).toContain('0.08 0.2 0.65 rg');
  });

  it('says so when the font of a text cannot be fetched', async () => {
    const pdf = await PDFDocument.create();

    pdf.addPage();
    vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
    // The one look that no test above has fetched
    const result = save(pdf, { marks: [text('Paid', { italic: true })] });

    await expect(result).rejects.toBeInstanceOf(FormProblem);
    await expect(result).rejects.toThrow('Check your connection');
  });

  it('draws shapes and pictures', async () => {
    const pdf = await PDFDocument.create();
    const picture = new Blob([
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      ),
    ]);
    const place = { page: 1, left: 10, top: 10 };

    pdf.addPage();
    pdf.addPage();
    const { blob } = await save(pdf, {
      marks: [
        {
          ...place,
          id: 1,
          kind: 'shape',
          shape: tick,
          scale: 2,
          color: inks.black,
        },
        { ...place, id: 2, kind: 'picture', picture, width: 40, height: 20 },
        {
          ...place,
          id: 3,
          kind: 'picture',
          picture,
          width: 4,
          height: 2,
          page: 2,
        },
      ],
    });
    const saved = inside(await load(blob));

    expect(saved).toContain('12.2 0 l');
    expect(saved.match(/40 0 0 20 0 0 cm/g)).toHaveLength(1);
  });

  it('keeps a form open unless a mark lies on a field', async () => {
    const beside = await save(await withField(), { marks: [text('Beside')] });

    // Field: 160 to 200 from the top. This text: 200.5 to 224.5
    const below = await save(await withField(), {
      marks: [text('Below', { top: 200.5 })],
    });
    const over = await save(await withField(), {
      marks: [text('Over', { top: 170 })],
    });

    for (const { blob, isFlattened } of [beside, below]) {
      expect(isFlattened).toBe(false);
      expect((await load(blob)).getForm().getFields()).toHaveLength(1);
    }
    expect(over.isFlattened).toBe(true);
    expect((await load(over.blob)).getForm().getFields()).toHaveLength(0);
    expect((await read(over.blob)).map((item) => item.text)).toEqual([
      'Mwila',
      'Over',
    ]);
  });

  it('keeps a value that the form only holds as text', async () => {
    const pdf = await withField();
    const [widget] = pdf.getForm().getTextField('name').acroField.getWidgets();

    widget.dict.delete(PDFName.of('AP'));
    const { blob } = await saveChanges(
      new Blob([
        (await pdf.save({ updateFieldAppearances: false })) as BlobPart,
      ]),
      {
        marks: [text('Over', { top: 170 })],
        values: {},
        turns: {},
        removed: [],
      },
    );

    expect((await read(blob)).map((item) => item.text)).toContain('Mwila');
  });

  it('really takes deleted pages out of the file', async () => {
    const pdf = await PDFDocument.create();

    for (const words of ['First', 'SECRET', 'Third']) {
      pdf.addPage([400, 600]).drawText(words, { x: 10, y: 10 });
    }
    const { blob, pages } = await save(pdf, {
      removed: [2],
      marks: [text('Mark', { page: 3 }), text('Gone', { page: 2 })],
    });
    const saved = inside(await load(blob));

    expect(pages).toBe(2);
    expect((await read(blob, 2)).map((item) => item.text)).toEqual([
      'Third',
      'Mark',
    ]);
    expect(saved).toContain(hex('Third'));
    expect(saved).not.toContain(hex('SECRET'));

    await expect(save(pdf, { removed: [1, 2, 3] })).rejects.toThrow(
      'at least one',
    );
  });

  it('locks a locked file again', async () => {
    const pdf = await PDFDocument.create();

    pdf.addPage();
    pdf.encrypt({ userPassword: '1234', ownerPassword: 'owner' });
    const { blob } = await save(pdf, { marks: [text('One')] }, '1234');

    const task = pdfjs.getDocument({
      data: await blob.arrayBuffer(),
      password: '1234',
      verbosity: 0,
    });
    const allowed = await (await task.promise).getPermissions();

    // Or we would refuse to change our own file later
    expect(!allowed || allowed.has(pdfjs.PermissionFlag.MODIFY_CONTENTS)).toBe(
      true,
    );
    expect((await load(blob, '1234')).getPageCount()).toBe(1);
    await expect(load(blob)).rejects.toThrow();
  });

  it('opens a file again that only its author had locked', async () => {
    const pdf = await PDFDocument.create();

    pdf.addPage();
    pdf.encrypt({
      userPassword: '',
      ownerPassword: 'owner',
      permissions: { fillingForms: true },
    });
    const { blob } = await save(pdf, { marks: [text('One')] });

    expect((await read(blob))[0].text).toBe('One');
  });

  it('names the connection when a part of our own code does not load', async () => {
    vi.resetModules();
    vi.doMock('@cantoo/pdf-lib', () => {
      throw new TypeError('Failed to fetch dynamically imported module');
    });
    const fresh = await import('@/lib/pdf-marks');

    await expect(
      fresh.saveChanges(new Blob(), {
        marks: [],
        values: {},
        turns: {},
        removed: [],
      }),
    ).rejects.toThrow('Check your connection');
    vi.doUnmock('@cantoo/pdf-lib');
  });
});
