'use client';

import { useEffect, useRef, useState } from 'react';

import { FormProblem } from '@/lib/pdf-text';
import { openPdf, PasswordNeeded, type PdfView } from '@/lib/pdf-view';

export type OpenedPdf = {
  /** New for each file, to start its screen afresh. */
  id: number;
  file: File;
  password?: string;
  view: PdfView;
};

/** Opens the PDF that the user chooses, and frees it afterwards. */
export function usePdf() {
  const [opened, setOpened] = useState<OpenedPdf | null>(null);
  /** A locked file that waits for its password. */
  const [locked, setLocked] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [isOpening, setIsOpening] = useState(false);
  const latest = useRef(0);
  const view = useRef<PdfView | null>(null);

  const free = () => {
    void view.current?.close();
    view.current = null;
  };

  useEffect(
    () => () => {
      latest.current = -1; // a file that is still opening is not wanted
      free();
    },
    [],
  );

  const choose = async (file: File, password?: string) => {
    const mine = ++latest.current;

    free();
    setOpened(null);
    setLocked(null);
    setError('');
    setIsOpening(true);

    try {
      const next = await openPdf(file, password);

      if (mine !== latest.current) {
        void next.close();

        return;
      }
      view.current = next;
      if (!next.canMark) {
        free();
        setError('The author of this PDF does not allow changes.');
      } else {
        setOpened({ id: mine, file, password, view: next });
      }
    } catch (reason) {
      if (mine !== latest.current) return;
      if (reason instanceof PasswordNeeded) {
        setLocked(file);
        if (password !== undefined) {
          setError('That password does not open this PDF. Try again.');
        }
      } else {
        setError(
          reason instanceof FormProblem
            ? reason.message
            : `Could not read ${file.name}. It may be damaged.`,
        );
      }
    }
    setIsOpening(false);
  };

  return { opened, locked, error, isOpening, choose };
}
