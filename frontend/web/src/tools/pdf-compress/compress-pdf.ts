import type { PDFDict, PDFRawStream } from '@cantoo/pdf-lib';

import { encodeImage, fitWithin } from '@/lib/images';
import { loadPdf, lockLikeSource } from '@/lib/pdf-load';

/** The longest side of a picture in pixels, and its JPEG quality. */
export const strengths = {
  // About 150 dots per inch when the picture fills an A4 page
  good: { side: 1754, quality: 70 },
  small: { side: 1200, quality: 50 },
};

export type Strength = keyof typeof strengths;

// Smaller pictures, such as logos, have little to give
const WORTH_IT = 10_000;

/**
 * Drops the Exif and color profile parts of a JPEG. PDF readers ignore them, so
 * a browser that obeys them would turn the picture or change its colors.
 */
export function dropProfiles(jpeg: Uint8Array): Uint8Array {
  const kept: number[][] = [[0, 2]];
  let at = 2;

  while (jpeg[at] === 0xff && jpeg[at + 1] !== 0xda && at + 4 < jpeg.length) {
    const end = at + 2 + (jpeg[at + 2]! << 8) + jpeg[at + 3]!;

    if (jpeg[at + 1] !== 0xe1 && jpeg[at + 1] !== 0xe2) kept.push([at, end]);
    at = end;
  }
  kept.push([at, jpeg.length]);

  const parts = kept.map(([start, end]) => jpeg.subarray(start, end));
  const result = new Uint8Array(
    parts.reduce((total, part) => total + part.length, 0),
  );

  parts.reduce((offset, part) => {
    result.set(part, offset);

    return offset + part.length;
  }, 0);

  return result;
}

/** Gray or red-green-blue samples, as the browser wants them. */
function toPixels(
  samples: Uint8Array,
  width: number,
  height: number,
  channels: number,
): ImageData {
  if (samples.length < width * height * channels) throw new Error('Too short.');
  const image = new ImageData(width, height);

  for (let pixel = 0; pixel < width * height; pixel++) {
    for (let color = 0; color < 3; color++) {
      image.data[pixel * 4 + color] =
        samples[pixel * channels + (channels === 3 ? color : 0)]!;
    }
    image.data[pixel * 4 + 3] = 255;
  }

  return image;
}

/**
 * Makes the pictures in a PDF smaller, and touches nothing else. Pictures of a
 * kind it does not know stay as they are. `sample` is the largest one it
 * changed, to judge the quality by.
 */
export async function compressPdf(
  file: Blob,
  strength: Strength,
  onProgress: (done: number, total: number) => void,
  password?: string,
): Promise<{ blob: Blob; pages: number; sample: Blob | null }> {
  const lib = await import('@cantoo/pdf-lib');
  const { PDFArray, PDFName, PDFNumber } = lib;
  const pdf = await loadPdf(file, password);
  const { side, quality } = strengths[strength];
  const name = (text: string) => PDFName.of(text);

  /** 3 for color, 1 for gray, 0 for a kind that we leave alone. */
  const countChannels = (dict: PDFDict) => {
    const space = dict.lookup(name('ColorSpace'));
    const kind = space instanceof PDFArray ? space.lookup(0) : space;

    if (kind === name('DeviceRGB') || kind === name('CalRGB')) return 3;
    if (kind === name('DeviceGray') || kind === name('CalGray')) return 1;
    if (kind === name('ICCBased') && space instanceof PDFArray) {
      const profile = space.lookup(1);
      const count =
        profile instanceof lib.PDFStream && profile.dict.lookup(name('N'));

      if (count instanceof PDFNumber && count.asNumber() !== 4) {
        return count.asNumber();
      }
    }

    return 0;
  };

  const readPicture = ({ dict, contents }: PDFRawStream, channels: number) => {
    const filters = dict.lookup(name('Filter'));
    const filter =
      filters instanceof PDFArray && filters.size() === 1
        ? filters.lookup(0)
        : filters;

    if (filter === name('DCTDecode')) {
      return new Blob([dropProfiles(contents) as BlobPart]);
    }
    // With DecodeParms the samples are stored in a way the library cannot undo
    if (filter !== name('FlateDecode') || dict.has(name('DecodeParms'))) {
      return null;
    }

    return toPixels(
      lib.decodePDFRawStream(lib.PDFRawStream.of(dict, contents)).decode(),
      dict.lookup(name('Width'), PDFNumber).asNumber(),
      dict.lookup(name('Height'), PDFNumber).asNumber(),
      channels,
    );
  };

  const streams = pdf.context
    .enumerateIndirectObjects()
    .flatMap(([ref, object]) =>
      object instanceof lib.PDFRawStream ? [{ ref, stream: object }] : [],
    );
  // A mask says how see-through a picture is. JPEG marks would show in it
  const masks = new Set(
    streams.flatMap(({ stream }) =>
      ['SMask', 'Mask'].map((key) => stream.dict.get(name(key))),
    ),
  );
  const pictures = streams.filter(({ ref, stream: { dict, contents } }) => {
    const bits = dict.lookup(name('BitsPerComponent'));
    const mask = dict.lookup(name('SMask'));

    return (
      dict.lookup(name('Subtype')) === name('Image') &&
      contents.length >= WORTH_IT &&
      !masks.has(ref) &&
      bits instanceof PDFNumber &&
      bits.asNumber() === 8 &&
      countChannels(dict) > 0 &&
      // These give colors another meaning, which a JPEG would break
      !dict.has(name('Decode')) &&
      !(dict.lookup(name('Mask')) instanceof PDFArray) &&
      !(mask instanceof lib.PDFStream && mask.dict.has(name('Matte')))
    );
  });

  let sample: Blob | null = null;
  let largest = 0;

  // One at a time, because phones run out of memory on several large pictures
  for (const [index, { ref, stream }] of pictures.entries()) {
    onProgress(index + 1, pictures.length);
    try {
      const channels = countChannels(stream.dict);
      const picture = readPicture(stream, channels);

      if (!picture) continue;
      let size = { width: 0, height: 0 };
      const jpeg = await encodeImage(
        picture,
        'jpeg',
        quality,
        (width, height) => {
          size = fitWithin(width, height, { width: side, height: side });

          return size;
        },
      );

      if (jpeg.size > stream.contents.length * 0.9) continue;
      const dict = stream.dict.clone();

      dict.set(name('Width'), PDFNumber.of(size.width));
      dict.set(name('Height'), PDFNumber.of(size.height));
      dict.set(name('Filter'), name('DCTDecode'));
      dict.delete(name('DecodeParms'));
      // Browsers write gray pictures in color too
      if (channels === 1) dict.set(name('ColorSpace'), name('DeviceRGB'));
      pdf.context.assign(
        ref,
        lib.PDFRawStream.of(dict, new Uint8Array(await jpeg.arrayBuffer())),
      );
      if (size.width * size.height > largest) {
        largest = size.width * size.height;
        sample = jpeg;
      }
    } catch {
      // A picture that this browser cannot read stays as it is
    }
  }

  lockLikeSource(pdf, password);

  return {
    blob: new Blob([(await pdf.save()) as BlobPart], {
      type: 'application/pdf',
    }),
    pages: pdf.getPageCount(),
    sample,
  };
}
