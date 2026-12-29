import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { downloadBlob } from '@/lib/files';
import { compressImage } from '@/tools/image-compress/compress-image';
import { ImageCompress } from '@/tools/image-compress/image-compress';

vi.mock('@/lib/files', async (original) => ({
  ...(await original<typeof import('@/lib/files')>()),
  downloadBlob: vi.fn(),
}));
vi.mock('@/tools/image-compress/compress-image', async (original) => ({
  ...(await original<typeof import('@/tools/image-compress/compress-image')>()),
  compressImage: vi.fn(),
}));

const photo = (name: string, size = 2048) =>
  new File(['x'.repeat(size)], name, { type: 'image/png' });

async function choose(...files: File[]) {
  await userEvent.upload(screen.getByLabelText('Choose photos'), files);
  await screen.findByText('Add more photos');
}

const makeSmaller = () =>
  userEvent.click(screen.getByRole('button', { name: 'Make smaller' }));

beforeEach(() => {
  vi.mocked(compressImage).mockReset();
  vi.mocked(compressImage).mockResolvedValue(new Blob(['x'.repeat(1024)]));
  let count = 0;

  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++count}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});

it('shows only the file picker before a photo is chosen', () => {
  render(<ImageCompress />);
  expect(screen.queryByRole('button', { name: 'Make smaller' })).toBeNull();
});

it('compresses a photo and downloads it', async () => {
  render(<ImageCompress />);
  await choose(photo('a.png'));
  await userEvent.click(screen.getByRole('radio', { name: 'WebP' }));
  fireEvent.change(screen.getByRole('slider', { name: /Quality/ }), {
    target: { value: '75' },
  });
  await makeSmaller();

  expect(await screen.findByText('2 KB to 1 KB')).toBeInTheDocument();
  expect(compressImage).toHaveBeenCalledWith(expect.any(File), 'webp', 75);

  await userEvent.click(
    screen.getByRole('button', { name: 'Download a_compressed.webp' }),
  );
  expect(downloadBlob).toHaveBeenCalledWith(
    expect.any(Blob),
    'a_compressed.webp',
  );
});

it('reports a bad file and still finishes the others', async () => {
  vi.mocked(compressImage).mockRejectedValueOnce(new Error('bad image'));
  render(<ImageCompress />);
  await choose(photo('bad.png'), photo('good.png'));
  await makeSmaller();

  expect(await screen.findByRole('alert')).toHaveTextContent('bad.png');
  expect(
    await screen.findByText('good_compressed.jpg', { selector: 'p' }),
  ).toBeInTheDocument();
});

it('says so when the result is not smaller', async () => {
  render(<ImageCompress />);
  await choose(photo('tiny.png', 10));
  await userEvent.click(screen.getByRole('radio', { name: 'PNG' }));
  expect(screen.queryByRole('slider')).not.toBeInTheDocument();
  await makeSmaller();

  expect(await screen.findByText(/Not smaller/)).toBeInTheDocument();
});

it('frees the images when the user leaves', async () => {
  const { unmount } = render(<ImageCompress />);

  await choose(photo('a.png'));
  await makeSmaller();
  await screen.findByText('a_compressed.jpg', { selector: 'p' });
  unmount();

  await waitFor(() =>
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:2'),
  );
});

it('names a file it cannot use and keeps the chosen photos', async () => {
  render(<ImageCompress />);
  await choose(photo('a.png'));
  await makeSmaller();
  expect(
    await screen.findByRole('heading', { name: 'Your photo is ready' }),
  ).toHaveFocus();

  await userEvent.click(
    screen.getByRole('button', { name: 'Back to your photos' }),
  );
  const notes = new File(['x'], 'notes.txt', { type: 'text/plain' });

  fireEvent.drop(screen.getByLabelText('Choose photos'), {
    dataTransfer: {
      types: ['Files'],
      files: [notes],
      items: [{ kind: 'file', type: notes.type, getAsFile: () => notes }],
    },
  });
  expect(await screen.findByRole('alert')).toHaveTextContent('notes.txt');
  expect(screen.getByRole('list', { name: 'Chosen photos' })).toHaveTextContent(
    'a.png',
  );
});

it('shows the new size in pixels', async () => {
  render(<ImageCompress />);

  await choose(photo('a.png'));
  await makeSmaller();
  await screen.findByText('a_compressed.jpg', { selector: 'p' });
  fireEvent.load(
    screen.getByRole('list', { name: 'Results' }).querySelector('img')!,
  );
  expect(screen.getByText(/pixels/)).toBeInTheDocument();
});
