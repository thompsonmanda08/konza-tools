import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

import { FormProblem } from '@/lib/pdf-text';
import { openPdf, PasswordNeeded } from '@/lib/pdf-view';

vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  version: '1.2.3',
  GlobalWorkerOptions: {},
  AnnotationMode: { ENABLE: 1, ENABLE_FORMS: 2 },
  PermissionFlag: {
    MODIFY_CONTENTS: 8,
    MODIFY_ANNOTATIONS: 32,
    FILL_INTERACTIVE_FORMS: 256,
    ASSEMBLE: 1024,
  },
  getDocument: vi.fn(),
  PDFWorker: vi.fn(function (this: { destroyed: boolean; destroy(): void }) {
    this.destroyed = false;
    this.destroy = () => (this.destroyed = true);
  }),
}));

const file = new Blob(['x']);
const named = (name: string) => Object.assign(new Error(name), { name });

/** A drawing job that ends only when told to, or when cancelled. */
function job() {
  let finish = () => {};
  let fail = (_: Error) => {};
  const promise = new Promise<void>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });

  return {
    promise,
    finish: () => finish(),
    cancel: vi.fn(() => fail(named('RenderingCancelledException'))),
  };
}

function fake({
  permissions = null as number[] | null,
  info = {},
  signatures = null as object[] | null,
} = {}) {
  const page = {
    view: [20, 30, 320, 530],
    rotate: 0,
    cleanup: vi.fn(),
    getViewport: vi.fn(({ scale }: { scale: number }) => ({
      width: 300 * scale,
      height: 500 * scale,
    })),
    render: vi.fn(),
  };
  const destroy = vi.fn(async () => {});

  vi.mocked(pdfjs.getDocument).mockReturnValue({
    destroy,
    promise: Promise.resolve({
      numPages: 7,
      getPage: async () => page,
      getPermissions: async () => permissions && new Set(permissions),
      getMetadata: async () => ({ info }),
      getSignatures: async () => signatures,
    }),
  } as never);

  return { page, destroy };
}

const fails = (error: Error) =>
  vi.mocked(pdfjs.getDocument).mockReturnValue({
    destroy: async () => {},
    promise: Promise.reject(error),
  } as never);

describe('openPdf', () => {
  it('gives the size of the visible page, turned', async () => {
    fake();
    const view = await openPdf(file);

    expect(view.pageCount).toBe(7);
    expect(await view.size(1, 0)).toEqual({ width: 300, height: 500 });
    expect(await view.size(1, 90)).toEqual({ width: 500, height: 300 });
  });

  it('drops an old drawing when a new one starts', async () => {
    const { page } = fake();
    const [first, second] = [job(), job()];

    page.render.mockReturnValueOnce(first).mockReturnValueOnce(second);
    const view = await openPdf(file);
    const canvas = document.createElement('canvas');
    const old = view.draw(canvas, 1, 0, 300, true);

    await vi.waitFor(() => expect(page.render).toHaveBeenCalledTimes(1));
    const next = view.draw(canvas, 2, 0, 300, true);

    await expect(old).resolves.toBeUndefined();
    expect(first.cancel).toHaveBeenCalled();
    await vi.waitFor(() => expect(page.render).toHaveBeenCalledTimes(2));
    second.finish();
    await next;

    // Replaced before its page was even there
    page.render.mockClear().mockReturnValue({ promise: Promise.resolve() });
    await Promise.all([
      view.draw(canvas, 1, 0, 300, true),
      view.draw(canvas, 2, 0, 300, true),
    ]);
    expect(page.render).toHaveBeenCalledTimes(1);
  });

  it('keeps the canvas small enough for a phone', async () => {
    const { page } = fake();

    vi.stubGlobal('devicePixelRatio', 4);
    page.render.mockReturnValue({ promise: Promise.resolve() });
    const canvas = document.createElement('canvas');

    await (await openPdf(file)).draw(canvas, 1, 0, 2000, false);
    expect(canvas.width * canvas.height).toBeLessThanOrEqual(16_000_000);
    expect(canvas.width).toBeGreaterThan(3000);
    // Left out, because inputs lie over them
    expect(page.render.mock.calls[0][0]).toMatchObject({ annotationMode: 2 });
  });

  it('frees the file when closed', async () => {
    const { destroy } = fake();

    await (await openPdf(file)).close();
    expect(destroy).toHaveBeenCalled();
  });

  it.each([
    [null, true, true],
    [[], false, false],
    [[256], true, false],
    [[32], true, false],
    [[1024], false, true],
    [[8], true, true],
  ])('reads permissions %j', async (permissions, canMark, canChangePages) => {
    fake({ permissions });
    expect(await openPdf(file)).toMatchObject({ canMark, canChangePages });
  });

  it('knows a signed file', async () => {
    fake();
    expect((await openPdf(file)).isSigned).toBe(false);
    fake({ signatures: [{}] });
    expect((await openPdf(file)).isSigned).toBe(true);
  });

  it('says what the user can do when a file does not open', async () => {
    fails(named('PasswordException'));
    await expect(openPdf(file)).rejects.toBeInstanceOf(PasswordNeeded);

    fake({ info: { IsXFAPresent: true, IsAcroFormPresent: false } });
    await expect(openPdf(file)).rejects.toThrow(/Adobe's desktop program/);

    fails(new Error('Setting up fake worker failed'));
    await expect(openPdf(file)).rejects.toThrow(/update your browser/);
    await expect(openPdf(file)).rejects.toBeInstanceOf(FormProblem);

    fails(named('InvalidPDFException'));
    await expect(openPdf(file)).rejects.not.toBeInstanceOf(FormProblem);
  });

  it('opens every PDF in one worker, and a new one after it failed', async () => {
    const worker = () =>
      (vi.mocked(pdfjs.getDocument).mock.lastCall![0] as { worker: unknown })
        .worker;

    fake();
    await openPdf(file);
    const first = worker();
    await openPdf(file);
    expect(worker()).toBe(first);

    fails(new Error('Setting up fake worker failed'));
    await expect(openPdf(file)).rejects.toBeInstanceOf(FormProblem);
    fake();
    await openPdf(file);
    expect(worker()).not.toBe(first);
  });
});
