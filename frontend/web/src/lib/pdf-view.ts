import type { PDFDocumentProxy, PDFWorker, RenderTask } from 'pdfjs-dist';

import { type Field, readFields } from '@/lib/pdf-fields';
import { PasswordNeeded } from '@/lib/pdf-load';
import { FormProblem } from '@/lib/pdf-text';

const worker = new URL(
  'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  import.meta.url,
);

// Phones fail on canvases above about 16 megapixels
const MAX_PIXELS = 16_000_000;

/** In points, as shown. */
export type Size = { width: number; height: number };

/** An open PDF. Pages count from 1. `turn` is added to the page's own turn. */
export type PdfView = {
  pageCount: number;
  isSigned: boolean;
  /** Its author allows adding marks and filling in fields. */
  canMark: boolean;
  /** Its author allows turning and deleting pages. */
  canChangePages: boolean;
  size(page: number, turn: number): Promise<Size>;
  /**
   * Draws a page `width` CSS pixels wide. A new call drops the last one.
   * Without `fields`, the form's own fields are left out for inputs to cover.
   */
  draw(
    canvas: HTMLCanvasElement,
    page: number,
    turn: number,
    width: number,
    fields: boolean,
  ): Promise<void>;
  /** The form's own fields on a page. */
  fields(page: number, turn: number): Promise<Field[]>;
  close(): Promise<void>;
};

export { PasswordNeeded };

const viewerProblem = () =>
  new FormProblem(
    'Could not load the page viewer. Check your connection, or update your browser and try again.',
  );

/** Folder with the files pdf.js needs for some PDFs. See copy-pdfjs.mjs. */
export const pdfFiles = (version: string) => `/pdfjs/${version}`;

// One worker for every PDF: each new one downloads and starts pdf.js again
let shared: PDFWorker | null = null;

export async function openPdf(file: Blob, password?: string): Promise<PdfView> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs').catch(() => {
    throw viewerProblem();
  });
  const files = pdfFiles(pdfjs.version);

  pdfjs.GlobalWorkerOptions.workerSrc = worker.href;
  if (!shared || shared.destroyed) shared = new pdfjs.PDFWorker();

  const task = pdfjs.getDocument({
    worker: shared,
    data: await file.arrayBuffer(),
    password,
    cMapUrl: `${files}/cmaps/`,
    standardFontDataUrl: `${files}/standard_fonts/`,
    iccUrl: `${files}/iccs/`,
    wasmUrl: `${files}/wasm/`,
  });

  try {
    return await describe(await task.promise, () => task.destroy(), pdfjs);
  } catch (reason) {
    await task.destroy();
    if (!(reason instanceof Error)) throw reason;
    if (reason.name === 'PasswordException') {
      throw new PasswordNeeded(password !== undefined);
    }
    if (/worker/i.test(reason.message)) {
      // Start again on the next try, in case the connection is back
      shared?.destroy();
      shared = null;
      throw viewerProblem();
    }
    throw reason;
  }
}

async function describe(
  pdf: PDFDocumentProxy,
  close: () => Promise<void>,
  {
    AnnotationMode,
    PermissionFlag,
  }: typeof import('pdfjs-dist/legacy/build/pdf.mjs'),
): Promise<PdfView> {
  const info = (await pdf.getMetadata()).info as Record<string, unknown>;

  if (info.IsXFAPresent && !info.IsAcroFormPresent) {
    throw new FormProblem(
      "This form was made for Adobe's desktop program and cannot be filled in here.",
    );
  }

  const permissions = await pdf.getPermissions();
  const allows = (...flags: number[]) =>
    !permissions || flags.some((flag) => permissions.has(flag));
  let latest = 0;
  let task: RenderTask | null = null;

  return {
    pageCount: pdf.numPages,
    isSigned: Boolean((await pdf.getSignatures())?.length),
    canMark: allows(
      PermissionFlag.MODIFY_CONTENTS,
      PermissionFlag.MODIFY_ANNOTATIONS,
      PermissionFlag.FILL_INTERACTIVE_FORMS,
    ),
    canChangePages: allows(
      PermissionFlag.MODIFY_CONTENTS,
      PermissionFlag.ASSEMBLE,
    ),
    close,

    async size(number, turn) {
      const page = await pdf.getPage(number);
      // Not the viewport's size: that also counts the page's own unit
      const [left, bottom, right, top] = page.view;
      const [width, height] = [right - left, top - bottom];

      return (page.rotate + turn) % 180 === 0
        ? { width, height }
        : { width: height, height: width };
    },

    async fields(number, turn) {
      return readFields(await pdf.getPage(number), turn);
    },

    async draw(canvas, number, turn, width, fields) {
      const mine = ++latest;

      task?.cancel();
      task = null;

      const page = await pdf.getPage(number);

      if (mine !== latest) return;

      const rotation = (page.rotate + turn) % 360;
      const plain = page.getViewport({ scale: 1, rotation });
      const height = (width * plain.height) / plain.width;
      const sharpness = Math.min(
        window.devicePixelRatio || 1,
        Math.sqrt(MAX_PIXELS / (width * height)),
      );
      const viewport = page.getViewport({
        scale: (width * sharpness) / plain.width,
        rotation,
      });

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      task = page.render({
        canvas,
        viewport,
        annotationMode: fields
          ? AnnotationMode.ENABLE
          : AnnotationMode.ENABLE_FORMS,
      });

      try {
        await task.promise;
        page.cleanup();
      } catch (reason) {
        if ((reason as Error).name !== 'RenderingCancelledException') {
          throw reason;
        }
      }
    },
  };
}
