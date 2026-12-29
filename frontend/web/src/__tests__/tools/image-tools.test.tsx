import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import ImageConvertPage from '@/app/(tools)/image-convert/page';
import ImageResizePage from '@/app/(tools)/image-resize/page';
import { downloadBlob } from '@/lib/files';
import { encodeImage } from '@/lib/images';
import { convertImage } from '@/tools/image-convert/convert-image';
import {
  newSize,
  readSize,
  resizeImage,
} from '@/tools/image-resize/resize-image';

vi.mock('@/lib/files', async (original) => ({
  ...(await original<typeof import('@/lib/files')>()),
  downloadBlob: vi.fn(),
}));
vi.mock('@/lib/images', async (original) => ({
  ...(await original<typeof import('@/lib/images')>()),
  encodeImage: vi.fn(),
}));

const file = (name: string, type: string) => new File(['x'], name, { type });
/** The size the last image was saved at, for an original of this size. */
const sizeFor = (width: number, height: number) =>
  vi.mocked(encodeImage).mock.lastCall![3](width, height);

beforeEach(() => {
  let count = 0;

  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++count}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.mocked(encodeImage)
    .mockReset()
    .mockImplementation(
      async (_file, format) => new Blob(['x'], { type: `image/${format}` }),
    );
});

describe('readSize', () => {
  it.each([
    ['800', '', { width: 800, height: undefined }],
    ['', ' 600 ', { width: undefined, height: 600 }],
    ['800', '600', { width: 800, height: 600 }],
  ])('reads "%s" and "%s"', (width, height, size) => {
    expect(readSize(width, height)).toEqual(size);
  });

  it.each([
    ['', ''],
    ['0', ''],
    ['800', '0'],
    ['4097', ''],
    ['-5', ''],
    ['1.5', ''],
    ['wide', '600'],
  ])('refuses "%s" and "%s"', (width, height) => {
    expect(readSize(width, height)).toBeNull();
  });
});

describe('newSize', () => {
  it('keeps the shape when one side is given', () => {
    expect(newSize(4000, 3000, { width: 800 })).toEqual({
      width: 800,
      height: 600,
      crop: false,
    });
    expect(newSize(4000, 3000, { height: 300 })).toMatchObject({ width: 400 });
    expect(newSize(4000, 2, { width: 10 })).toMatchObject({ height: 1 });
  });

  it('crops when both sides are given', () => {
    expect(newSize(4000, 3000, { width: 300, height: 300 })).toEqual({
      width: 300,
      height: 300,
      crop: true,
    });
  });

  it('refuses a side that becomes too large', () => {
    expect(() => newSize(100, 3000, { width: 4000 })).toThrow('too large');
  });
});

describe('resizeImage', () => {
  it.each([
    ['image/png', 'image/png'],
    ['image/webp', 'image/webp'],
    ['image/jpeg', 'image/jpeg'],
    ['image/heic', 'image/jpeg'],
  ])('%s is saved as %s', async (from, to) => {
    const blob = await resizeImage(file('a', from), { width: 100 });

    expect(blob.type).toBe(to);
  });

  it('saves WebP as PNG when the browser cannot write WebP', async () => {
    vi.mocked(encodeImage).mockRejectedValueOnce(new Error('cannot save WEBP'));
    const blob = await resizeImage(file('a', 'image/webp'), { width: 100 });

    expect(blob.type).toBe('image/png');
  });
});

it('convertImage keeps the size, up to what phones can handle', async () => {
  await convertImage(new Blob(), 'png');
  expect(sizeFor(3000, 2000)).toEqual({ width: 3000, height: 2000 });
  expect(sizeFor(8192, 4096)).toEqual({ width: 4096, height: 2048 });
});

async function choose(...files: File[]) {
  await userEvent.upload(screen.getByLabelText('Choose photos'), files);
  await screen.findByText('Add more photos');
}
const click = (name: string) =>
  userEvent.click(screen.getByRole('button', { name }));

it('Image Resize waits for a size, then resizes and downloads', async () => {
  render(<ImageResizePage />);
  await choose(file('a.png', 'image/png'));
  const start = screen.getByRole('button', { name: 'Resize' });

  expect(start).toBeDisabled();
  await userEvent.type(screen.getByLabelText(/Width/), '300');
  expect(start).toBeEnabled();
  await userEvent.type(screen.getByLabelText(/Height/), '300');
  expect(screen.getByText(/exactly this size/)).toBeInTheDocument();
  await click('Resize');
  await screen.findByText('a_resized.png', { selector: 'p' });
  expect(sizeFor(4000, 3000)).toMatchObject({ width: 300, height: 300 });
  await click('Download a_resized.png');
  expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'a_resized.png');
});

it('Image Convert saves in the chosen format', async () => {
  render(<ImageConvertPage />);
  await choose(file('a.png', 'image/png'), file('b.webp', 'image/webp'));
  await click('Convert');
  expect(
    await screen.findByText('b.jpg', { selector: 'p' }),
  ).toBeInTheDocument();

  await click('Back to your photos');
  await userEvent.click(screen.getByRole('radio', { name: 'WebP' }));
  expect(screen.getByText(/Small files for websites/)).toBeInTheDocument();
  await click('Convert');
  // Two photos: one button saves both
  await click('Download all 2');
  await vi.waitFor(() =>
    expect(downloadBlob).toHaveBeenLastCalledWith(expect.any(Blob), 'b.webp'),
  );
  expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'a.webp');
});
