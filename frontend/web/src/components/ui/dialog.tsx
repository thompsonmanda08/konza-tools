'use client';

import { X } from 'lucide-react';
import { type PropsWithChildren, useId, useLayoutEffect, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * A window over the page: at the bottom on a phone, in the middle on a wider
 * screen. It is open for as long as it is rendered.
 */
export function Dialog({
  title,
  className,
  onClose,
  children,
}: PropsWithChildren<{
  title: string;
  className?: string;
  onClose: () => void;
}>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    const element = dialog.current!;

    element.showModal();
    element.querySelector('textarea')?.focus();

    // Closed before it is taken away, so that the focus goes back
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      className={cn(
        'mx-auto mt-auto mb-0 max-h-[90dvh] w-full max-w-lg animate-rise overflow-y-auto overscroll-contain rounded-t-4xl bg-white text-gray-900 backdrop:bg-gray-900/55 sm:mb-auto sm:rounded-4xl',
        className,
      )}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      // Still open when React runs the effect twice in development
      onClose={(event) => !event.currentTarget.open && onClose()}
    >
      <div className="space-y-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-medium" id={id}>
            {title}
          </h2>
          <Button
            aria-label="Close"
            className="min-w-11 px-3"
            variant="ghost"
            onClick={onClose}
          >
            <X aria-hidden />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
