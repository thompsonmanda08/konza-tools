import { readFileSync } from 'node:fs';
import path from 'node:path';

import { PDFDocument } from '@cantoo/pdf-lib';

const folder = path.resolve('node_modules/pdfjs-dist/standard_fonts');
const serif = { serif: true, bold: false, italic: false };
const plain = { ...serif, serif: false };

const fetched = vi.fn(
  async (url: string) =>
    new Response(readFileSync(path.join(folder, path.basename(url)))),
);
const names = () => fetched.mock.calls.map(([url]) => path.basename(url));

/** Fresh each time: it remembers what it has fetched. */
async function fresh() {
  vi.resetModules();

  return import('@/lib/pdf-font');
}

beforeEach(() => {
  fetched.mockClear();
  vi.stubGlobal('fetch', fetched);
});

describe('faceFor', () => {
  it('keeps Western letters serif', async () => {
    const { faceFor } = await fresh();

    expect(faceFor('Plot 5 é €\n“K20” – ok', serif)).toEqual(serif);
    // An accent that comes as its own character
    expect(faceFor('e\u0301', serif)).toEqual(serif);
  });

  it.each(['ŋ', 'ŵ'])('is not serif for %s', async (letter) => {
    const { faceFor } = await fresh();

    expect(
      faceFor(`Ng'andu ${letter}`, { serif: true, bold: true, italic: true }),
    ).toEqual({ serif: false, bold: true, italic: true });
  });
});

describe('loadFont', () => {
  it('fetches one file for each look, once', async () => {
    const { loadFont } = await fresh();

    await loadFont({ ...plain, bold: true });
    await loadFont({ ...plain, bold: true });
    expect(names()).toEqual(['LiberationSans-Bold.ttf']);

    await loadFont({ ...plain, italic: true });
    await loadFont({ ...plain, bold: true, italic: true });
    await loadFont();
    expect(names().slice(1)).toEqual([
      'LiberationSans-Italic.ttf',
      'LiberationSans-BoldItalic.ttf',
      'LiberationSans-Regular.ttf',
    ]);
  });

  it('tries again after a failure', async () => {
    const { loadFont } = await fresh();
    const { FormProblem: Problem } = await import('@/lib/pdf-text');

    fetched.mockRejectedValueOnce(new TypeError('offline'));
    await expect(loadFont()).rejects.toBeInstanceOf(Problem);
    expect((await loadFont()).byteLength).toBeGreaterThan(100_000);
  });
});

describe('embedFont', () => {
  it('fetches nothing for serif', async () => {
    const { embedFont } = await fresh();
    const font = await embedFont(await PDFDocument.create(), {
      ...serif,
      bold: true,
    });

    expect(font.name).toBe('Times-Bold');
    expect(fetched).not.toHaveBeenCalled();
  });
});

describe('fontStyle', () => {
  it('describes the look for the screen', async () => {
    const { fontStyle } = await fresh();

    expect(fontStyle({ ...serif, italic: true })).toMatchObject({
      fontFamily: expect.stringMatching(/^"Times New Roman"/),
      fontWeight: 400,
      fontStyle: 'italic',
    });
    expect(fontStyle({ ...plain, bold: true })).toMatchObject({
      fontFamily: expect.stringMatching(/^"Konza PDF"/),
      fontWeight: 700,
      fontStyle: 'normal',
    });
  });
});
