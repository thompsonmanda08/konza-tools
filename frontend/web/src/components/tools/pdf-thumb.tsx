'use client';

import { FileText, LockKeyhole } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { openPdf, PasswordNeeded, type PdfView } from '@/lib/pdf-view';

let queue: Promise<unknown> = Promise.resolve();

/** Runs one job after another: a cheap phone has little memory for open PDFs. */
function inTurn(job: () => Promise<void>) {
  queue = queue.then(job, job);
}

export type ThumbResult = { pages: number } | 'locked' | 'failed';

/**
 * The first page of a PDF, small. Give it a new `key` for a new file or
 * password: it reads the file once.
 */
export function PdfThumb({
  file,
  password,
  onRead,
}: {
  file: File;
  password?: string;
  onRead: (result: ThumbResult) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const report = useRef(onRead);
  const [state, setState] = useState<'reading' | 'locked' | 'failed' | 'done'>(
    'reading',
  );

  useEffect(() => {
    report.current = onRead;
  });

  useEffect(() => {
    let gone = false;

    inTurn(async () => {
      if (gone) return;
      let view: PdfView | null = null;

      try {
        view = await openPdf(file, password);
        const element = canvas.current;

        if (gone || !element) return;
        await view.draw(element, 1, 0, element.clientWidth || 160, true);
        if (gone) return;
        setState('done');
        report.current({ pages: view.pageCount });
      } catch (reason) {
        if (gone) return;
        const result = reason instanceof PasswordNeeded ? 'locked' : 'failed';

        setState(result);
        report.current(result);
      } finally {
        await view?.close();
      }
    });

    return () => {
      gone = true;
    };
  }, [file, password]);

  return (
    <div className="relative grid aspect-[3/4] place-items-center overflow-hidden rounded-xl bg-white">
      <canvas
        ref={canvas}
        aria-hidden
        className="pointer-events-none absolute inset-0 m-auto max-h-full w-full object-contain"
        hidden={state !== 'done'}
      />
      {state === 'locked' && (
        <LockKeyhole aria-hidden className="size-8 text-accent" />
      )}
      {(state === 'failed' || state === 'reading') && (
        <FileText aria-hidden className="size-8 text-gray-400" />
      )}
    </div>
  );
}
