import { PDFDocument } from '@cantoo/pdf-lib';

import { compressImage } from '@/tools/image-compress/compress-image';
import { imagesToPdf } from '@/tools/pdf-convert/images-to-pdf';
import { mergePdfs } from '@/tools/pdf-merge/merge-pdfs';
import { countPages, parsePages, takePages } from '@/tools/pdf-split/split-pdf';

vi.mock('@/tools/image-compress/compress-image', () => ({
  compressImage: vi.fn(),
}));

/** A PDF whose page widths tell the pages apart. */
async function pdf(name: string, ...widths: number[]) {
  const document = await PDFDocument.create();

  widths.forEach((width) => document.addPage([width, 500]));

  return new File([(await document.save()) as BlobPart], name, {
    type: 'application/pdf',
  });
}

async function sizes(blob: Blob) {
  const document = await PDFDocument.load(await blob.arrayBuffer());

  return document
    .getPages()
    .map((page) => [Math.round(page.getWidth()), Math.round(page.getHeight())]);
}

const widths = async (blob: Blob) =>
  (await sizes(blob)).map(([width]) => width);

describe('mergePdfs', () => {
  it('joins every page in order', async () => {
    const { blob, pages } = await mergePdfs([
      await pdf('b.pdf', 201, 202),
      await pdf('a.pdf', 101),
    ]);

    expect(pages).toBe(3);
    expect(blob.type).toBe('application/pdf');
    expect(await widths(blob)).toEqual([201, 202, 101]);
  });

  it('names the file it cannot read', async () => {
    await expect(
      mergePdfs([await pdf('a.pdf', 101), new File(['hello'], 'bad.pdf')]),
    ).rejects.toMatchObject({ fileName: 'bad.pdf' });
  });

  it('does not take a locked file', async () => {
    const document = await PDFDocument.create();

    document.addPage();
    document.encrypt({ userPassword: 'secret', ownerPassword: 'secret' });
    const locked = new File([(await document.save()) as BlobPart], 'lock.pdf');

    await expect(mergePdfs([locked])).rejects.toMatchObject({
      fileName: 'lock.pdf',
      isLocked: true,
    });
    await expect(
      mergePdfs([{ file: locked, password: 'wrong' }]),
    ).rejects.toMatchObject({ isLocked: true });

    const { pages, blob } = await mergePdfs([
      await pdf('a.pdf', 101),
      { file: locked, password: 'secret' },
    ]);

    expect(pages).toBe(2);
    // The joined PDF has no password
    expect(await widths(blob)).toHaveLength(2);
  });

  it('opens a PDF that only limits changes, with no password', async () => {
    const document = await PDFDocument.create();

    document.addPage([150, 500]);
    document.encrypt({ userPassword: '', ownerPassword: 'owner' });
    const limited = new File([(await document.save()) as BlobPart], 'l.pdf');

    expect((await mergePdfs([limited])).pages).toBe(1);
  });
});

describe('takePages', () => {
  it('gives a locked PDF the same password', async () => {
    const document = await PDFDocument.create();

    [101, 102].forEach((width) => document.addPage([width, 500]));
    document.encrypt({ userPassword: 'secret', ownerPassword: 'secret' });
    const locked = new File([(await document.save()) as BlobPart], 'l.pdf');

    await expect(countPages(locked)).rejects.toMatchObject({ isWrong: false });
    await expect(countPages(locked, 'no')).rejects.toMatchObject({
      isWrong: true,
    });
    expect(await countPages(locked, 'secret')).toBe(2);

    const blob = await takePages(locked, [2], 'secret');
    const result = await PDFDocument.load(await blob.arrayBuffer(), {
      password: 'secret',
    });

    expect(result.getPage(0).getWidth()).toBe(102);
    await expect(PDFDocument.load(await blob.arrayBuffer())).rejects.toThrow(
      /encrypted/,
    );
  });
});

describe('parsePages', () => {
  it.each([
    ['2', [2]],
    ['1-3, 5', [1, 2, 3, 5]],
    ['5,1 - 2', [5, 1, 2]],
    ['1-3,2', [1, 2, 3]],
  ])('reads %s', (text, pages) => {
    expect(parsePages(text, 5)).toEqual(pages);
  });

  it.each(['', '0', '6', '3-1', '1-99999999999', '1,,2', 'all', '-2', '1.5'])(
    'refuses "%s"',
    (text) => {
      expect(parsePages(text, 5)).toBeNull();
    },
  );
});

it('takes the chosen pages in the chosen order', async () => {
  const file = await pdf('a.pdf', 101, 102, 103);

  expect(await countPages(file)).toBe(3);
  expect(await widths(await takePages(file, [3, 1]))).toEqual([103, 101]);
});

describe('imagesToPdf', () => {
  /** The smallest JPEG header pdf-lib reads a size from. */
  const jpeg = (width: number, height: number) => {
    const size = [height >> 8, height & 255, width >> 8, width & 255];

    // prettier-ignore
    return new Blob([new Uint8Array([
      0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, ...size, 3,
      1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0, 0xff, 0xd9,
    ])]);
  };
  const photo = (name: string) => new File(['x'], name);

  it('turns each page to match its image, and reports bad files', async () => {
    vi.mocked(compressImage)
      .mockResolvedValueOnce(jpeg(2000, 1000))
      .mockRejectedValueOnce(new Error('bad image'))
      .mockResolvedValueOnce(jpeg(1000, 2000));
    const { blob, pages, failed } = await imagesToPdf([
      photo('wide.jpg'),
      photo('bad.heic'),
      photo('tall.jpg'),
    ]);

    expect(pages).toBe(2);
    expect(failed).toEqual(['bad.heic']);
    expect(await sizes(blob!)).toEqual([
      [842, 595],
      [595, 842],
    ]);
  });

  it('makes no PDF when nothing could be read', async () => {
    vi.mocked(compressImage).mockRejectedValue(new Error('bad image'));
    expect(await imagesToPdf([photo('bad.heic')])).toEqual({
      blob: null,
      pages: 0,
      failed: ['bad.heic'],
    });
  });
});
