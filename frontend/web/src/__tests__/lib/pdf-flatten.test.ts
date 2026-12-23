import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  decodePDFRawStream,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  type PDFTextField,
} from '@cantoo/pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

import { readFields } from '@/lib/pdf-fields';
import { type Changes, saveChanges } from '@/lib/pdf-marks';

const font = readFileSync(
  path.resolve(
    'node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf',
  ),
);

beforeEach(() => {
  vi.stubGlobal('fetch', async () => new Response(font));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

const save = async (pdf: PDFDocument, changes: Partial<Changes>) => {
  const bytes = await pdf.save({ updateFieldAppearances: false });

  return saveChanges(new Blob([bytes as BlobPart]), {
    marks: [],
    ink: 'black',
    values: {},
    turns: {},
    removed: [],
    ...changes,
  });
};

const open = async (blob: Blob) => {
  const data = await blob.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data, verbosity: 0 }).promise;
  const page = await pdf.getPage(1);
  const { items } = await page.getTextContent();

  return {
    fields: await readFields(page, 0),
    text: items.flatMap((item) => ('str' in item && item.str ? [item] : [])),
  };
};

/** A form with a second page, so that deleting it makes the form plain. */
async function form() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([400, 600]);

  pdf.addPage([400, 600]);
  const add = (name: string, value: string, y = 400) => {
    const field = pdf.getForm().createTextField(name);

    field.setText(value);
    field.addToPage(page, { x: 50, y, width: 200, height: 20 });

    return field;
  };

  return { pdf, page, add };
}

const widgetOf = (field: PDFTextField) => field.acroField.getWidgets()[0].dict;

describe('changes to awkward files', () => {
  it('takes a deleted page out when another page links to it', async () => {
    const pdf = await PDFDocument.create();
    const [first, second] = [pdf.addPage(), pdf.addPage()];

    first.drawText('First', { x: 10, y: 10 });
    second.drawText('SECRET', { x: 10, y: 10 });
    first.node.addAnnot(
      pdf.context.register(
        pdf.context.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [0, 0, 50, 50],
          Dest: [second.ref, 'Fit'],
        }),
      ),
    );
    const { blob } = await save(pdf, { removed: [2] });
    const saved = await PDFDocument.load(await blob.arrayBuffer());
    const content = saved.context
      .enumerateIndirectObjects()
      .flatMap(([, item]) =>
        item instanceof PDFRawStream
          ? [Buffer.from(decodePDFRawStream(item).decode()).toString()]
          : [],
      )
      .join('\n');
    const hex = (words: string) =>
      Buffer.from(words).toString('hex').toUpperCase();

    expect(content).toContain(hex('First'));
    expect(content).not.toContain(hex('SECRET'));
  });

  it('never prints a hidden field', async () => {
    const { pdf, add } = await form();

    add('shown', 'Mwila');
    widgetOf(add('hidden', 'internal', 300)).set(
      PDFName.of('F'),
      PDFNumber.of(2),
    );
    const { text } = await open((await save(pdf, { removed: [2] })).blob);

    expect(text.map(({ str }) => str)).toEqual(['Mwila']);
  });

  it('stops when a value of the form would turn into empty boxes', async () => {
    const { pdf, add } = await form();
    const field = add('name', 'x');

    field.acroField.dict.set(PDFName.of('V'), PDFHexString.fromText('中 ok'));
    widgetOf(field).delete(PDFName.of('AP'));
    await expect(save(pdf, { removed: [2] })).rejects.toThrow('中');
  });

  it('fits a long value that the form only holds as text', async () => {
    const { pdf, add } = await form();
    const field = add('name', 'x');
    const long = 'A long name that is wider than its own box, by far';

    field.acroField.dict.set(PDFName.of('V'), PDFHexString.fromText(long));
    widgetOf(field).delete(PDFName.of('AP'));
    const { text } = await open((await save(pdf, { removed: [2] })).blob);

    expect(text.map(({ str }) => str).join('')).toBe(long);
    expect(text[0].width).toBeLessThan(200);
  });

  it('keeps a value whose drawing does not start at zero', async () => {
    const { pdf, add } = await form();
    const field = add('name', 'Mwila');
    const { x, y } = field.acroField.getWidgets()[0].getRectangle();
    const helvetica = await pdf.embedFont('Helvetica');

    // Drawn far from zero, as some programs do
    widgetOf(field)
      .lookup(PDFName.of('AP'), PDFDict)
      .set(
        PDFName.of('N'),
        pdf.context.register(
          pdf.context.stream('BT /F 12 Tf 1002 1005 Td (Mwila) Tj ET', {
            Type: 'XObject',
            Subtype: 'Form',
            BBox: [1000, 1000, 1201, 1021],
            Resources: { Font: { F: helvetica.ref } },
          }),
        ),
      );
    const { text } = await open((await save(pdf, { removed: [2] })).blob);

    expect(text.map(({ str }) => str)).toEqual(['Mwila']);
    expect(text[0].transform[4]).toBeGreaterThan(x);
    expect(text[0].transform[4]).toBeLessThan(x + 10);
    expect(text[0].transform[5]).toBeGreaterThan(y);
    expect(text[0].transform[5]).toBeLessThan(y + 20);
  });

  it('ticks a box that the file does not draw', async () => {
    const { pdf, page } = await form();
    const box = pdf.getForm().createCheckBox('agree');

    box.addToPage(page, { x: 50, y: 300, width: 20, height: 20 });
    box.acroField.getWidgets()[0].dict.delete(PDFName.of('AP'));
    const { blob } = await save(pdf, { values: { agree: 'Yes' } });

    expect((await open(blob)).fields[0].value).toBe('Yes');
    await expect(save(pdf, { values: { agree: 'Maybe' } })).rejects.toThrow(
      '"agree"',
    );
  });

  it('fills in every field of the same name', async () => {
    const { pdf, add } = await form();

    add('name', '');
    add('other', '', 300).acroField.setPartialName('name');
    const { blob } = await save(pdf, { values: { name: 'Mwila' } });

    expect((await open(blob)).fields.map(({ value }) => value)).toEqual([
      'Mwila',
      'Mwila',
    ]);
  });

  it('forgets a value on a page that is gone', async () => {
    const { pdf } = await form();
    const field = pdf.getForm().createTextField('small');

    field.setMaxLength(3);
    field.addToPage(pdf.getPage(1), { x: 50, y: 50, width: 30, height: 10 });
    const { pages } = await save(pdf, {
      removed: [2],
      values: { small: 'far too long' },
    });

    expect(pages).toBe(1);
  });
});
