import { PDFDocument, PDFPage } from '@cantoo/pdf-lib';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import PassportPage from '@/app/(tools)/passport-photo/page';
import { downloadBlob } from '@/lib/files';
import { encodeImage } from '@/lib/images';
import {
  layOut,
  makePhotos,
  moveView,
  readMm,
  toPixels,
  visibleArea,
} from '@/tools/passport-photo/make-photo';

vi.mock('@/lib/files', async (original) => ({
  ...(await original<typeof import('@/lib/files')>()),
  downloadBlob: vi.fn(),
}));
vi.mock('@/lib/images', async (original) => ({
  ...(await original<typeof import('@/lib/images')>()),
  encodeImage: vi.fn(),
}));

const common = { width: 35, height: 45 };
const square = { width: 50.8, height: 50.8 };
const image = { width: 3000, height: 4000 };
const middle = { zoom: 1, x: 0.5, y: 0.5 };
const file = new File(['x'], 'me.png', { type: 'image/png' });
// The parts of a JPEG that a PDF needs: the start mark and the frame header
const jpeg = new Uint8Array([
  0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 2, 19, 1, 157, 3, 1, 34, 0, 2, 17, 1, 3, 17,
  1, 0xff, 0xd9,
]);

beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:photo');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.mocked(encodeImage)
    .mockReset()
    .mockResolvedValue(new Blob([jpeg], { type: 'image/jpeg' }));
});

it('makes the pixel sizes that offices ask for', () => {
  expect([35, 45, 50.8].map(toPixels)).toEqual([413, 531, 600]);
});

it('readMm takes sizes from 20 to 90', () => {
  expect(readMm('38', ' 50.8 ')).toEqual({ width: 38, height: 50.8 });
  for (const wrong of ['', '19', '91', '90.5', '-35', '3.5', 'x', '1e1']) {
    expect(readMm('35', wrong)).toBeNull();
  }
});

describe('the frame', () => {
  it('keeps the shape of the printed photo', () => {
    const area = visibleArea(image, common, middle);

    expect(area.width / area.height).toBeCloseTo(35 / 45);
    expect(area).toMatchObject({ width: 3000, left: 0 });
    expect(visibleArea(image, common, { ...middle, zoom: 2 }).width).toBe(1500);
  });

  it('moves with the finger and stops at the edges', () => {
    const view = { ...middle, zoom: 2 };
    const before = visibleArea(image, common, view);
    const moved = moveView(image, common, view, 0.1, 0);

    expect(visibleArea(image, common, moved).left).toBeCloseTo(
      before.left - 150,
    );
    const far = moveView(image, common, view, -99, 99);
    const area = visibleArea(image, common, far);

    expect(area.left + area.width).toBeCloseTo(3000);
    expect(area.top).toBeCloseTo(0);
    // It comes back at once, with no slack to drag through first
    const back = moveView(image, common, far, 0.1, 0);

    expect(visibleArea(image, common, back).left).toBeCloseTo(area.left - 150);
  });
});

describe('layOut', () => {
  it.each([
    [common, 'photo', 8],
    [common, 'a4', 30],
    [square, 'photo', 2],
    [square, 'a4', 15],
    [{ width: 90, height: 90 }, 'photo', 1],
    [{ width: 20, height: 20 }, 'a4', 117],
  ] as const)('puts %o on %s paper %i times', (size, paper, count) => {
    const { page, places } = layOut(size, paper);

    expect(places).toHaveLength(count);
    for (const { x, y } of places) {
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(2.99);
      expect(x + size.width).toBeLessThanOrEqual(page.width - 2.99);
      expect(y + size.height).toBeLessThanOrEqual(page.height - 2.99);
    }
  });
});

it('makePhotos prints each photo at its true size', async () => {
  const drawImage = vi.spyOn(PDFPage.prototype, 'drawImage');
  const { sheet, count } = await makePhotos(file, common, middle, 'photo');
  const [page] = (await PDFDocument.load(await sheet.arrayBuffer())).getPages();

  expect(page.getWidth()).toBeCloseTo(6 * 72);
  expect(page.getHeight()).toBeCloseTo(4 * 72);
  expect(drawImage).toHaveBeenCalledTimes(count);
  expect(drawImage.mock.lastCall![1]!.width! / 72).toBeCloseTo(35 / 25.4);
  expect(drawImage.mock.lastCall![1]!.height! / 72).toBeCloseTo(45 / 25.4);
  expect(vi.mocked(encodeImage).mock.lastCall![3](3000, 4000)).toEqual({
    width: 413,
    height: 531,
    area: visibleArea(image, common, middle),
  });
});

describe('the screen', () => {
  const choose = async (size = image) => {
    await userEvent.upload(screen.getByLabelText('Choose a photo'), file);
    const picture = screen.getByAltText('Yours, in the frame');

    Object.defineProperties(picture, {
      naturalWidth: { value: size.width },
      naturalHeight: { value: size.height },
    });
    fireEvent.load(picture);

    return picture;
  };
  const make = () =>
    userEvent.click(screen.getByRole('button', { name: 'Make the photos' }));

  it('moves the photo and makes a photo and a sheet', async () => {
    render(<PassportPage />);
    expect(
      screen.queryByRole('button', { name: 'Make the photos' }),
    ).toBeNull();
    const picture = await choose();
    const frame = screen.getByRole('application');

    fireEvent.change(screen.getByLabelText('Zoom'), { target: { value: '2' } });
    expect(picture.style.width).toBe('200%');
    expect(picture.style.left).toBe('-50%');
    fireEvent.keyDown(frame, { key: 'ArrowRight' });
    expect(picture.style.left).toBe('-48%');
    fireEvent.keyDown(frame, { key: 'a' });
    expect(picture.style.left).toBe('-48%');

    frame.setPointerCapture = vi.fn();
    Object.defineProperties(frame, {
      clientWidth: { value: 100 },
      clientHeight: { value: 100 },
    });
    fireEvent.pointerMove(frame, { clientX: 90, clientY: 0 });
    expect(picture.style.left).toBe('-48%');
    fireEvent.pointerDown(frame, { clientX: 0, clientY: 0 });
    fireEvent.pointerMove(frame, { clientX: 10, clientY: 0 });
    fireEvent.pointerUp(frame);
    expect(parseFloat(picture.style.left)).toBeCloseTo(-38);

    await make();
    expect(await screen.findByText(/413 × 531 pixels/)).toBeInTheDocument();
    expect(screen.getByText(/8 photos on 10 × 15 cm/)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Download me_id.jpg' }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Download me_sheet.pdf' }),
    );
    expect(vi.mocked(downloadBlob).mock.calls.map(([, name]) => name)).toEqual([
      'me_id.jpg',
      'me_sheet.pdf',
    ]);

    // Back to the same photo, still in place
    await userEvent.click(
      screen.getByRole('button', { name: 'Back to your photo' }),
    );
    expect(screen.queryByRole('button', { name: /Download/ })).toBeNull();
    expect(parseFloat(picture.style.left)).toBeCloseTo(-38);
  });

  it('takes another size, and warns about a small photo', async () => {
    render(<PassportPage />);
    await choose({ width: 200, height: 300 });
    expect(screen.getByText(/may look blurry/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Other' }));
    expect(
      screen.getByRole('button', { name: 'Make the photos' }),
    ).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Width in mm'), '90');
    await userEvent.type(screen.getByLabelText('Height in mm'), '90');
    await make();
    expect(await screen.findByText(/1 photo on/)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Back to your photo' }),
    );
    await userEvent.click(screen.getByRole('radio', { name: '51 × 51' }));
    expect(screen.getByText(/US visa/)).toBeInTheDocument();
  });

  it('says when a photo cannot be used', async () => {
    render(<PassportPage />);
    await choose();
    vi.mocked(encodeImage).mockRejectedValue(new Error('no'));
    await make();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not make the photos',
    );
    fireEvent.error(screen.getByAltText('Yours, in the frame'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'could not open the photo',
    );
    expect(screen.queryByAltText('Yours, in the frame')).toBeNull();
  });
});
