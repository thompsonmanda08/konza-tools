import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InferenceSession } from 'onnxruntime-web/wasm';

import { BackgroundRemoval } from '@/tools/background-removal/background-removal';
import { cutOut, stop } from '@/tools/background-removal/cut-out';
import { toInput, toMask } from '@/tools/background-removal/mask';

vi.mock('onnxruntime-web/wasm', () => ({
  env: { wasm: {} },
  InferenceSession: { create: vi.fn() },
  Tensor: class {
    constructor(
      public type: string,
      public data: Float32Array,
      public dims: number[],
    ) {}
  },
}));

const photo = new File(['x'], 'shoe.jpg', { type: 'image/jpeg' });

describe('the mask', () => {
  it('gives the model each color apart, on its own scale', () => {
    const input = toInput(new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 9]));

    expect([...input].map((value) => Number(value.toFixed(2)))).toEqual([
      2.25, -2.12, -2.04, -2.04, -1.8, -1.8,
    ]);
  });

  it('keeps the subject, drops faint leftovers', () => {
    const mask = toMask(new Float32Array([1, 0.7, 0.35, 0.1, 0]))!;

    expect([3, 7, 11, 15, 19].map((index) => mask[index])).toEqual([
      255, 255, 127, 0, 0,
    ]);
  });

  it('finds nothing when no pixel stands out', () => {
    expect(toMask(new Float32Array([0.22, 0.01]))).toBeNull();
  });
});

describe('the worker', () => {
  const start = async () => {
    const post = vi
      .spyOn(window, 'postMessage')
      .mockImplementation(() => undefined);

    vi.resetModules();
    await import('@/tools/background-removal/cut-out.worker');
    await (
      self.onmessage as unknown as (event: { data: Float32Array }) => void
    )({ data: new Float32Array(3) });

    return post;
  };

  afterEach(() => {
    self.onmessage = null;
  });

  it('answers with the first output of the model', async () => {
    const scores = new Float32Array([1]);
    const run = vi
      .fn()
      .mockResolvedValue({ best: { data: scores }, step: { data: null } });

    vi.spyOn(window, 'fetch').mockResolvedValue(new Response('model'));
    vi.mocked(InferenceSession.create).mockResolvedValue({
      inputNames: ['photo'],
      outputNames: ['best', 'step'],
      run,
    } as unknown as InferenceSession);

    expect(await start()).toHaveBeenCalledWith(scores);
    expect(run.mock.lastCall![0].photo.dims).toEqual([1, 3, 320, 320]);
  });

  it('answers null when the model does not download', async () => {
    vi.spyOn(window, 'fetch').mockResolvedValue(
      new Response('', { status: 404 }),
    );
    expect(await start()).toHaveBeenCalledWith(null);
  });
});

describe('the tool', () => {
  let answer: Float32Array | null;
  const terminate = vi.fn();
  const close = vi.fn();
  const context = {
    drawImage: vi.fn(),
    putImageData: vi.fn(),
    fillRect: vi.fn(),
    getImageData: () => ({ data: new Uint8ClampedArray(8) }),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    answer = new Float32Array([1, 0]);
    vi.stubGlobal(
      'Worker',
      class {
        onmessage?: (event: { data: unknown }) => void;
        terminate = terminate;
        postMessage() {
          queueMicrotask(() => this.onmessage?.({ data: answer }));
        }
      },
    );
    vi.stubGlobal('createImageBitmap', () =>
      Promise.resolve({ width: 3840, height: 1920, close }),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as RenderingContext,
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
      (done, type) => done(new Blob(['cut'], { type })),
    );
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:cut');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });

  afterEach(() => {
    stop();
    vi.unstubAllGlobals();
  });

  it('saves a clear PNG, or a JPEG on white', async () => {
    expect((await cutOut(photo, 'clear')).type).toBe('image/png');
    expect(context.fillRect).not.toHaveBeenCalled();
    expect((await cutOut(photo, 'white')).type).toBe('image/jpeg');
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 1920, 960);
    expect(terminate).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('fails without a subject, and starts the model again after it failed', async () => {
    answer = new Float32Array([0.1, 0]);
    await expect(cutOut(photo, 'clear')).rejects.toThrow('No subject');
    expect(terminate).not.toHaveBeenCalled();

    answer = null;
    await expect(cutOut(photo, 'clear')).rejects.toThrow('model failed');
    expect(terminate).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledTimes(2);
  });

  const run = async () => {
    const view = render(<BackgroundRemoval />);

    await userEvent.upload(screen.getByLabelText('Choose photos'), photo);
    await screen.findByText('Add more photos');
    await userEvent.click(screen.getByRole('radio', { name: 'White' }));
    await userEvent.click(
      screen.getByRole('button', { name: 'Remove background' }),
    );

    return view;
  };

  it('offers the result, and frees the model when the user leaves', async () => {
    const { unmount } = await run();

    expect(
      await screen.findByRole('button', { name: 'Download shoe_cut.jpg' }),
    ).toBeInTheDocument();
    unmount();
    expect(terminate).toHaveBeenCalledOnce();
  });

  it('says what to do when it fails', async () => {
    answer = null;
    await run();
    expect(
      await screen.findByText(/could not process shoe.jpg. Check your conn/),
    ).toBeInTheDocument();
  });
});
