import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  decodePDFRawStream,
  degrees,
  PDFDocument,
  PDFName,
  PDFRawStream,
} from '@cantoo/pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

import { type Changes, type Mark, saveChanges, tick } from '@/lib/pdf-marks';
import { FormProblem } from '@/lib/pdf-text';

const font = readFileSync(
  path.resolve(
    'node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf',
  ),
);

beforeEach(() => {
  vi.stubGlobal('fetch', async () => new Response(font));
});

const text = (words: string, more: Partial<Mark> = {}): Mark =>
  ({
    id: 1,
    page: 1,
    kind: 'text',
    left: 100,
    top: 130,
    size: 20,
    spacing: 0,
    text: words,
    ...more,
  }) as Mark;

const save = async (
  pdf: PDFDocument,
  changes: Partial<Changes>,
  password?: string,
) =>
  saveChanges(
    new Blob([(await pdf.save()) as BlobPart]),
    { marks: [], ink: 'black', values: {}, turns: {}, removed: [], ...changes },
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

    return [{ text: item.str, x, y }];
  });

  await task.destroy();

  return result;
}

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
        { ...place, id: 1, kind: 'shape', shape: tick, scale: 2 },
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
        ink: 'blue',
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
});
