import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createWorker } from 'tesseract.js';

import TextPage from '@/app/(tools)/text-extractor/page';
import { downloadBlob } from '@/lib/files';
import { encodeImage } from '@/lib/images';
import { readText } from '@/tools/text-extractor/read-text';

vi.mock('tesseract.js', () => ({ createWorker: vi.fn() }));
vi.mock('@/lib/files', async (original) => ({
  ...(await original<typeof import('@/lib/files')>()),
  downloadBlob: vi.fn(),
}));
vi.mock('@/lib/images', async (original) => ({
  ...(await original<typeof import('@/lib/images')>()),
  encodeImage: vi.fn(),
}));

const recognize = vi.fn();
const terminate = vi.fn();
const photo = (name: string) => new File(['x'], name, { type: 'image/png' });
const found = (text: string, confidence = 90) => ({
  data: { text, confidence },
});

beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:photo');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('file')),
  );
  recognize.mockReset().mockResolvedValue(found('Hello there\n'));
  terminate.mockReset();
  vi.mocked(encodeImage)
    .mockReset()
    .mockResolvedValue(new Blob(['x']));
  vi.mocked(createWorker)
    .mockReset()
    .mockResolvedValue({ recognize, terminate } as never);
});

describe('readText', () => {
  it('joins the photos, and names those without text', async () => {
    recognize
      .mockResolvedValueOnce(found('One\n', 95))
      .mockResolvedValueOnce(found(' \n', 0))
      .mockRejectedValueOnce(new Error('broken'))
      .mockResolvedValueOnce(found('Two\n', 60));
    const photos = ['a.png', 'b.png', 'c.png', 'd.png'].map(photo);

    expect(await readText(photos, vi.fn())).toEqual({
      text: 'One\n\nTwo',
      confidence: 60,
      failed: ['b.png', 'c.png'],
    });
    expect(terminate).toHaveBeenCalledOnce();
    expect(vi.mocked(encodeImage).mock.lastCall![3](4800, 3600)).toEqual({
      width: 2400,
      height: 1800,
    });
  });

  it('reports the progress of reading only', async () => {
    const onProgress = vi.fn();

    recognize.mockImplementation(async () => {
      const { logger } = vi.mocked(createWorker).mock.lastCall![2]!;

      logger!({ status: 'initializing api', progress: 1 } as never);
      logger!({ status: 'recognizing text', progress: 0.456 } as never);

      return found('Hi');
    });
    await readText([photo('a.png')], onProgress);
    expect(onProgress.mock.calls.map(([progress]) => progress)).toEqual([
      null,
      { photo: 1, percent: 0 },
      { photo: 1, percent: 46 },
    ]);
  });

  it('loads nothing from another server', async () => {
    await readText([photo('a.png')], vi.fn());
    const options = vi.mocked(createWorker).mock.lastCall![2]!;
    const loaded = [
      options.workerPath,
      options.corePath,
      options.langPath,
      ...vi.mocked(fetch).mock.calls.map(([url]) => String(url)),
    ];

    expect(loaded).toHaveLength(5);
    for (const url of loaded) expect(url).not.toMatch(/jsdelivr|unpkg/);
  });

  it('fails when the reader cannot load', async () => {
    vi.mocked(fetch).mockImplementation(
      async () => new Response('', { status: 404 }),
    );
    await expect(readText([photo('a.png')], vi.fn())).rejects.toThrow('404');
    // What a download manager leaves behind
    vi.mocked(fetch).mockImplementation(
      async () => new Response(null, { status: 204 }),
    );
    await expect(readText([photo('a.png')], vi.fn())).rejects.toThrow('204');
    expect(createWorker).not.toHaveBeenCalled();
  });

  it('fails when the reader does not start, where the library hangs', async () => {
    vi.mocked(createWorker).mockImplementation(
      (_language, _engine, options) => {
        options!.errorHandler!('initialization failed');

        return new Promise(() => {});
      },
    );
    await expect(readText([photo('a.png')], vi.fn())).rejects.toBe(
      'initialization failed',
    );
  });
});

describe('the screen', () => {
  const read = async (...names: string[]) => {
    render(<TextPage />);
    await userEvent.upload(
      screen.getByLabelText('Choose photos'),
      names.map(photo),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Read the text' }),
    );
  };

  it('lets the user correct, copy and save the text', async () => {
    await read('a.png');
    const box = await screen.findByLabelText('You can correct it here');

    expect(box).toHaveValue('Hello there');
    expect(screen.getByText(/2 words/)).toBeInTheDocument();
    fireEvent.change(box, { target: { value: 'Hello Mary' } });
    const writeText = vi.fn();

    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const copy = screen.getByRole('button', { name: 'Copy the text' });

    fireEvent.click(copy);
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith('Hello Mary');
    writeText.mockRejectedValue(new Error('blocked'));
    fireEvent.click(copy);
    expect(await screen.findByText(/Could not copy/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Download text.txt' }));
    const [blob] = vi.mocked(downloadBlob).mock.lastCall!;

    expect(await blob.text()).toBe('Hello Mary');
  });

  it('goes back to the chosen photos from the result', async () => {
    await read('a.png');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Back to your photos' }),
    );
    expect(
      screen.getByRole('list', { name: 'Chosen photos' }),
    ).toHaveTextContent('a.png');
    expect(screen.queryByLabelText('You can correct it here')).toBeNull();
  });

  it('warns about a photo that is hard to read', async () => {
    recognize
      .mockResolvedValueOnce(found('H3l1o '.repeat(40), 40))
      .mockResolvedValueOnce(found(''));
    await read('a.png', 'b.png');
    expect(await screen.findByText(/hard to read/)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'No text found in b.png',
    );
  });

  it('shows only the start of the text until it is paid for', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://api.test');
    vi.mocked(fetch).mockImplementation(async () =>
      Response.json({ amount: '5.00' }),
    );
    recognize.mockResolvedValue(found(`${'word '.repeat(30)}secret`));
    await read('a.png');
    fireEvent.click(await screen.findByRole('button', { name: 'Download' }));
    expect(
      await screen.findByLabelText(/Mobile money number/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/secret/)).toBeNull();
    expect(screen.queryByLabelText('You can correct it here')).toBeNull();
  });

  it('says when the reader cannot load', async () => {
    vi.mocked(fetch).mockRejectedValue(new TypeError('offline'));
    await read('a.png');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the text reader',
    );
  });
});
