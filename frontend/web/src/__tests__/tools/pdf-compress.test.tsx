import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from '@cantoo/pdf-lib';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { encodeImage } from '@/lib/images';
import { compressPdf, dropProfiles } from '@/tools/pdf-compress/compress-pdf';
import { PDFCompress } from '@/tools/pdf-compress/pdf-compress';

vi.mock('@/lib/images', async (original) => ({
  ...(await original<typeof import('@/lib/images')>()),
  encodeImage: vi.fn(),
}));

const name = (text: string) => PDFName.of(text);
const SMALL = 500;

type Picture = { bytes?: Uint8Array; flate?: boolean; [key: string]: unknown };

/** A PDF with these pictures, and one page. */
async function pdf(...pictures: Picture[]) {
  const document = await PDFDocument.create();

  document.addPage();
  for (const { bytes, flate, ...keys } of pictures) {
    const dict = {
      Type: 'XObject',
      Subtype: 'Image',
      Width: 4000,
      Height: 2000,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
      ...keys,
    };
    // Does not repeat, so that packing it keeps it large
    const noise = Uint8Array.from(
      { length: 30_000 },
      (_, index) => (Math.sin(index) * 1e4) & 255,
    );

    document.context.register(
      flate
        ? document.context.flateStream(bytes ?? noise, dict as never)
        : document.context.stream(bytes ?? noise, {
            Filter: 'DCTDecode',
            ...dict,
          } as never),
    );
  }

  return new File([(await document.save()) as BlobPart], 'scan.pdf', {
    type: 'application/pdf',
  });
}

async function pictures(blob: Blob) {
  const document = await PDFDocument.load(await blob.arrayBuffer());

  return document.context
    .enumerateIndirectObjects()
    .flatMap(([, object]) =>
      object instanceof PDFRawStream &&
      object.dict.get(name('Subtype')) === name('Image')
        ? [object]
        : [],
    );
}

const widths = async (blob: Blob) =>
  (await pictures(blob)).map(({ dict }) =>
    dict.lookup(name('Width'), PDFNumber).asNumber(),
  );

beforeEach(() => {
  vi.stubGlobal(
    'ImageData',
    class {
      data: Uint8ClampedArray;
      constructor(
        public width: number,
        public height: number,
      ) {
        this.data = new Uint8ClampedArray(width * height * 4);
      }
    },
  );
  vi.mocked(encodeImage).mockReset();
  vi.mocked(encodeImage).mockImplementation(
    async (_picture, _format, _quality, sizeFor) => {
      sizeFor(4000, 2000);

      return new Blob([new Uint8Array(SMALL)]);
    },
  );
});

afterEach(() => vi.unstubAllGlobals());

describe('dropProfiles', () => {
  it('drops Exif and color profiles, and keeps the rest', () => {
    const start = [0xff, 0xd8];
    const exif = [0xff, 0xe1, 0, 4, 1, 1];
    const tables = [0xff, 0xdb, 0, 3, 7];
    const profile = [0xff, 0xe2, 0, 3, 2];
    const scan = [0xff, 0xda, 0, 2, 9, 0xff, 0xe1, 0xff, 0xd9];

    expect([
      ...dropProfiles(
        Uint8Array.from([...start, ...exif, ...tables, ...profile, ...scan]),
      ),
    ]).toEqual([...start, ...tables, ...scan]);
  });
});

/** The same PDF, locked with a password. */
async function lock(file: File, password = '1234') {
  const document = await PDFDocument.load(await file.arrayBuffer());

  document.encrypt({ userPassword: password, ownerPassword: password });

  return new File([(await document.save()) as BlobPart], file.name, {
    type: 'application/pdf',
  });
}

describe('compressPdf', () => {
  it('keeps the password of a locked PDF', async () => {
    const file = await lock(await pdf({}));
    const { blob } = await compressPdf(file, 'good', () => {}, '1234');

    await expect(PDFDocument.load(await blob.arrayBuffer())).rejects.toThrow(
      /encrypted/,
    );
    const again = await PDFDocument.load(await blob.arrayBuffer(), {
      password: '1234',
    });

    expect(again.getPageCount()).toBe(1);
  });

  it('makes pictures smaller and says how far it is', async () => {
    const onProgress = vi.fn();
    const file = await pdf({}, { ColorSpace: 'DeviceGray' });
    const { blob, pages, sample } = await compressPdf(file, 'good', onProgress);
    const [color, gray] = await pictures(blob);

    expect(pages).toBe(1);
    expect(sample?.size).toBe(SMALL);
    expect(blob.size).toBeLessThan(file.size / 10);
    expect(await widths(blob)).toEqual([1754, 1754]);
    expect(color.contents).toHaveLength(SMALL);
    expect(color.dict.lookup(name('Height'), PDFNumber).asNumber()).toBe(877);
    // The browser writes gray pictures in color
    expect(gray.dict.get(name('ColorSpace'))).toBe(name('DeviceRGB'));
    expect(onProgress.mock.calls).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  it('reads pictures that are not JPEG', async () => {
    const gray = {
      flate: true,
      Width: 200,
      Height: 150,
      ColorSpace: 'DeviceGray',
    };
    const { blob } = await compressPdf(await pdf(gray), 'small', vi.fn());
    const image = vi.mocked(encodeImage).mock.lastCall![0] as ImageData;
    const first = Math.trunc(Math.sin(1) * 1e4) & 255;

    expect([...image.data.slice(4, 8)]).toEqual([first, first, first, 255]);
    expect((await pictures(blob))[0].dict.get(name('Filter'))).toBe(
      name('DCTDecode'),
    );
  });

  it('follows color profiles with one or three colors only', async () => {
    const document = await PDFDocument.create();
    const add = (N: number) => {
      const profile = document.context.register(
        document.context.stream('profile', { N }),
      );

      document.context.register(
        document.context.stream(new Uint8Array(20_000), {
          Subtype: 'Image',
          Width: 4000,
          Height: 2000,
          BitsPerComponent: 8,
          Filter: ['DCTDecode'],
          ColorSpace: ['ICCBased', profile],
        }),
      );
    };

    [3, 1, 4].forEach(add);
    const file = new Blob([(await document.save()) as BlobPart]);

    expect(
      await widths((await compressPdf(file, 'good', vi.fn())).blob),
    ).toEqual([1754, 1754, 4000]);
  });

  it.each([
    ['CMYK', { ColorSpace: 'DeviceCMYK' }],
    ['one bit', { BitsPerComponent: 1 }],
    ['colors with another meaning', { Decode: [1, 0, 1, 0, 1, 0] }],
    ['a see-through color', { Mask: [0, 1, 0, 1, 0, 1] }],
    ['a predictor', { flate: true, DecodeParms: { Predictor: 15 } }],
    ['too few samples', { flate: true }],
    ['another format', { Filter: 'JPXDecode' }],
    ['a small logo', { bytes: new Uint8Array(900) }],
  ])('leaves a picture alone: %s', async (_kind, picture) => {
    const { blob, sample } = await compressPdf(
      await pdf(picture as Picture),
      'good',
      vi.fn(),
    );

    expect(await widths(blob)).toEqual([4000]);
    expect(sample).toBeNull();
  });

  it('leaves masks alone, and pictures that would not get smaller', async () => {
    const document = await PDFDocument.create();
    const keys = {
      Subtype: 'Image',
      Width: 4000,
      Height: 2000,
      BitsPerComponent: 8,
      Filter: 'DCTDecode',
    };
    const mask = document.context.register(
      document.context.stream(new Uint8Array(20_000), {
        ...keys,
        ColorSpace: 'DeviceGray',
      }),
    );

    document.context.register(
      document.context.stream(new Uint8Array(20_000), {
        ...keys,
        ColorSpace: 'DeviceRGB',
        SMask: mask,
      }),
    );
    const file = new Blob([(await document.save()) as BlobPart]);

    expect(
      await widths((await compressPdf(file, 'good', vi.fn())).blob),
    ).toEqual([4000, 1754]);

    vi.mocked(encodeImage).mockResolvedValue(
      new Blob([new Uint8Array(19_000)]),
    );
    expect(
      await widths((await compressPdf(file, 'good', vi.fn())).blob),
    ).toEqual([4000, 4000]);
  });
});

describe('the screen', () => {
  beforeEach(() => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:sample');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });

  const start = async (file: File, strength = 'Good quality') => {
    render(<PDFCompress />);
    await userEvent.upload(screen.getByLabelText('Choose a PDF'), file);
    await screen.findByText('Choose another PDF');
    await userEvent.click(screen.getByRole('radio', { name: strength }));
    await userEvent.click(screen.getByRole('button', { name: 'Make smaller' }));
  };

  it('shows the saving and a sample, then the download', async () => {
    await start(await pdf({}));
    expect(await screen.findByText(/9\d% smaller/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Part of/ })).toHaveAttribute(
      'src',
      'blob:sample',
    );
    expect(
      screen.getByRole('button', { name: 'Download scan_small.pdf' }),
    ).toBeInTheDocument();

    // Back, and another choice makes the result wrong
    await userEvent.click(
      screen.getByRole('button', { name: 'Back to your files' }),
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Smallest' }));
    expect(screen.queryByText(/is ready/)).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:sample');
  });

  it.each([
    ['Good quality', 'Try Smallest'],
    ['Smallest', 'cannot get much smaller'],
  ])('asks no money for nothing: %s', async (strength, answer) => {
    await start(await pdf(), strength);
    expect(await screen.findByRole('alert')).toHaveTextContent(answer);
    expect(screen.queryByText(/is ready/)).toBeNull();
  });

  it('asks for the password of a locked PDF', async () => {
    await start(await lock(await pdf({})));
    const password = await screen.findByLabelText(/Password/);

    await userEvent.type(password, 'nope{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('does not open');
    await userEvent.clear(password);
    await userEvent.type(password, '1234{Enter}');
    expect(await screen.findByText(/9\d% smaller/)).toBeInTheDocument();
    expect(screen.queryByText('This PDF is locked')).toBeNull();
  });

  it('reports a file it cannot read', async () => {
    await start(new File(['x'], 'bad.pdf', { type: 'application/pdf' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('read bad.pdf');
  });
});
