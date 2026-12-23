import { readFileSync } from 'node:fs';
import path from 'node:path';

import { degrees, PDFDocument, PDFHexString, PDFName } from '@cantoo/pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

import { type Field, readFields } from '@/lib/pdf-fields';
import { saveChanges } from '@/lib/pdf-marks';
import { FormProblem } from '@/lib/pdf-text';

const font = readFileSync(
  path.resolve(
    'node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf',
  ),
);

beforeEach(() => {
  vi.stubGlobal('fetch', async () => new Response(font));
});

async function form(turn = 0) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([400, 600]);
  const fields = pdf.getForm();
  const at = (y: number, width = 200) => ({ x: 50, y, width, height: 20 });

  page.setRotation(degrees(turn));
  fields.createTextField('name').addToPage(page, at(500));
  const comb = fields.createTextField('nrc');

  comb.setMaxLength(6);
  comb.enableCombing();
  comb.addToPage(page, at(450));
  fields.createCheckBox('agree').addToPage(page, at(400, 20));
  const sex = fields.createRadioGroup('sex');

  sex.addOptionToPage('F', page, at(350, 20));
  sex.addOptionToPage('M', page, { ...at(350, 20), x: 90 });
  // Shown names that differ from the stored ones, as Acrobat writes them
  sex.acroField.dict.set(
    PDFName.of('Opt'),
    pdf.context.obj([
      PDFHexString.fromText('Female'),
      PDFHexString.fromText('Male'),
    ]),
  );
  const city = fields.createDropdown('city');

  city.addOptions(['Lusaka', 'Ndola']);
  city.addToPage(page, at(300));
  city.acroField.dict.set(
    PDFName.of('Opt'),
    pdf.context.obj(
      [
        ['LSK', 'Lusaka'],
        ['NDL', 'Ndola'],
      ].map((pair) => pair.map((item) => PDFHexString.fromText(item))),
    ),
  );
  const fixed = fields.createTextField('number');

  fixed.setText('42');
  fixed.enableReadOnly();
  fixed.addToPage(page, at(250));

  return new Blob([(await pdf.save()) as BlobPart]);
}

async function open(blob: Blob) {
  const page = await (
    await pdfjs.getDocument({ data: await blob.arrayBuffer(), verbosity: 0 })
      .promise
  ).getPage(1);

  return {
    page,
    fields: await readFields(page, 0),
    drawn: ((await page.getAnnotations()) as { textContent?: string[] }[]).map(
      ({ textContent }) => textContent?.join(''),
    ),
  };
}

const fill = async (
  file: Blob,
  values: Record<string, string>,
  removed: number[] = [],
) => saveChanges(file, { marks: [], ink: 'black', values, turns: {}, removed });

const values = (fields: Field[]) =>
  Object.fromEntries(fields.map(({ name, value }) => [name, value]));

describe('form fields', () => {
  it('describes each field and where it is', async () => {
    const { fields, page } = await open(await form());

    expect(
      fields.map(({ name, kind, option }) => [name, kind, option]),
    ).toEqual([
      ['name', 'text', undefined],
      ['nrc', 'text', undefined],
      ['agree', 'check', 'Yes'],
      ['sex', 'radio', expect.any(String)],
      ['sex', 'radio', expect.any(String)],
      ['city', 'choice', undefined],
      ['number', 'text', undefined],
    ]);
    expect(fields[1]).toMatchObject({ maxLength: 6, isComb: true });
    expect(fields[5].options).toContainEqual({ value: 'NDL', label: 'Ndola' });
    expect(fields[6]).toMatchObject({ value: '42', isReadOnly: true });

    // The outline adds half a point on each side
    expect(Math.abs(fields[0].left - 50)).toBeLessThan(1);
    expect(Math.abs(fields[0].top - 80)).toBeLessThan(1);

    const [turned] = await readFields(page, 90);

    expect(Math.abs(turned.left - 500)).toBeLessThan(1);
    expect(Math.abs(turned.top - 50)).toBeLessThan(1);
    expect(turned.height).toBeGreaterThan(turned.width);
  });

  it('fills in every kind, and leaves the form open', async () => {
    const file = await form();
    const { fields } = await open(file);
    const male = fields[4].option!;
    const { blob, isFlattened } = await fill(file, {
      name: 'Aŋŵ',
      nrc: '123456',
      agree: 'Yes',
      sex: male,
      city: 'NDL',
    });
    const after = await open(blob);

    expect(isFlattened).toBe(false);
    expect(values(after.fields)).toEqual({
      name: 'Aŋŵ',
      nrc: '123456',
      agree: 'Yes',
      sex: male,
      city: 'NDL',
      number: '42',
    });
    expect(after.drawn[0]).toBe('Aŋŵ');

    // And empties them again
    const { blob: emptied } = await fill(blob, {
      name: '',
      agree: '',
      sex: '',
      city: '',
    });

    expect(values((await open(emptied)).fields)).toMatchObject({
      name: '',
      agree: '',
      sex: '',
      city: '',
    });
  });

  it('keeps the values when the form becomes plain content', async () => {
    const pdf = await PDFDocument.load(await (await form()).arrayBuffer());

    pdf.addPage();
    const { blob, isFlattened } = await fill(
      new Blob([(await pdf.save()) as BlobPart]),
      { name: 'Aŋŵ', city: 'LSK' },
      [2],
    );
    const { page, fields } = await open(blob);
    const text = (await page.getTextContent()).items
      .map((item) => ('str' in item ? item.str : ''))
      .join('');

    expect(isFlattened).toBe(true);
    expect(fields).toEqual([]);
    expect(text).toContain('Aŋŵ');
    expect(text).toContain('Lusaka');
    expect(text).toContain('42');
  });

  it('keeps the text inside its box', async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([400, 600]);
    const fields = pdf.getForm();
    const add = (name: string, y: number, look: string) => {
      const field = fields.createTextField(name);

      field.enableMultiline();
      field.addToPage(page, { x: 50, y, width: 200, height: 60 });
      field.acroField.getWidgets()[0].setDefaultAppearance(look);
    };

    pdf.addPage();
    add('large', 500, '/Helv 40 Tf 0 g');
    add('auto', 400, '/Helv 0 Tf 0 g');
    fields
      .createTextField('line')
      .addToPage(page, { x: 50, y: 300, width: 200, height: 20 });
    // Saving would write the size it used into the form
    const bytes = await pdf.save({ updateFieldAppearances: false });
    const file = new Blob([bytes as BlobPart]);
    const first = await fill(file, { auto: 'A', line: 'A' });
    const long = 'A long name that is wider than its own box';
    const { blob } = await fill(
      first.blob,
      { large: 'Plot 5\nKabulonga', auto: 'Plot 5\nKabulonga', line: long },
      [2],
    );
    const { items } = await (await open(blob)).page.getTextContent();
    const drawn = items.flatMap((item) =>
      'str' in item && item.str.trim() ? [item] : [],
    );
    const inside = (bottom: number, height: number) =>
      drawn.filter(
        ({ transform, height: size }) =>
          transform[5] > bottom && transform[5] + size * 0.7 < bottom + height,
      );

    expect(inside(500, 60).map(({ str }) => str)).toEqual([
      'Plot 5',
      'Kabulonga',
    ]);
    expect(inside(400, 60).map(({ str }) => str)).toEqual([
      'Plot 5',
      'Kabulonga',
    ]);
    expect(inside(400, 60)[0].height).toBeCloseTo(12);
    expect(
      inside(300, 20)
        .map(({ str }) => str)
        .join(''),
    ).toBe(long);
    expect(inside(300, 20)[0].width).toBeLessThan(200);

    await expect(fill(file, { large: 'word '.repeat(2000) })).rejects.toThrow(
      '"large" has no space for so much text',
    );
  });

  it('refuses what does not fit, and says so', async () => {
    const file = await form();

    await expect(fill(file, { nrc: '1234567' })).rejects.toThrow(
      '"nrc" has space for 6 letters',
    );
    await expect(fill(file, { name: '你' })).rejects.toThrow('你');
    await expect(fill(file, { ghost: 'x' })).rejects.toBeInstanceOf(
      FormProblem,
    );
  });
});
