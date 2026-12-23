import { encodeImage, fitWithin } from '@/lib/images';

const MAX_SIZE = { width: 1200, height: 1200 };

/**
 * Makes the paper around a stamp or signature white, so that it vanishes on the
 * page. A photo of white paper is gray. Photos without paper stay as they are.
 */
export function whiten({ data }: ImageData): void {
  const counts = new Uint32Array(256);

  for (let i = 0; i < data.length; i += 4) {
    counts[Math.max(data[i], data[i + 1], data[i + 2])] += 1;
  }

  // The paper is the light half of the picture: take the middle of it
  let left = data.length / 4 / 4;
  let paper = 255;

  while (paper > 0 && (left -= counts[paper]) > 0) paper -= 1;
  if (paper < 100) return;

  for (let i = 0; i < data.length; i += 4) {
    const parts = [data[i], data[i + 1], data[i + 2]];
    const isPaper = Math.min(...parts) > paper * 0.8;

    for (let part = 0; part < 3; part++) {
      data[i + part] = isPaper
        ? 255
        : Math.min(255, (parts[part] / paper) * 255);
    }
  }
}

/** Reads a photo of a stamp or a signature, ready to lie on a page. */
export async function readPicture(
  file: Blob,
): Promise<{ picture: Blob; width: number; height: number }> {
  // Also turns sideways phone photos upright
  const small = await encodeImage(file, 'png', 100, (width, height) =>
    fitWithin(width, height, MAX_SIZE),
  );
  const image = await createImageBitmap(small);
  const { width, height } = image;
  const canvas = document.createElement('canvas');

  Object.assign(canvas, { width, height });
  const context = canvas.getContext('2d');

  if (!context) throw new Error('This browser cannot process images.');
  // White under the clear parts, as on paper
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0);
  image.close();

  const pixels = context.getImageData(0, 0, width, height);

  whiten(pixels);

  const picture = await encodeImage(pixels, 'png', 100, () => ({
    width,
    height,
  }));

  return { picture, width, height };
}
