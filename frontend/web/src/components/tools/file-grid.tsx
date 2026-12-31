'use client';

import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { ShortName } from '@/components/tools/short-name';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export type GridFile = {
  key: number;
  file: File;
  /** A small picture of the file, such as <PdfThumb>. */
  preview: ReactNode;
  details: string;
};

/**
 * Chosen files as cards with a picture of each. With `onMove`, the order
 * matters: each card shows its place, and moves with arrows or a mouse drag.
 */
export function FileGrid({
  label,
  files,
  disabled,
  onMove,
  onRemove,
}: {
  label: string;
  files: GridFile[];
  disabled?: boolean;
  onMove?: (from: number, to: number) => void;
  onRemove?: (key: number) => void;
}) {
  const dragged = useRef<number | null>(null);

  return (
    <ol
      aria-label={label}
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4"
    >
      {files.map(({ key, file, preview, details }, index) => (
        <li
          key={key}
          className="animate-rise"
          draggable={Boolean(onMove) && !disabled}
          onDragOver={(event) => onMove && event.preventDefault()}
          onDragStart={() => (dragged.current = index)}
          onDrop={(event) => {
            event.preventDefault();
            if (dragged.current !== null && dragged.current !== index) {
              onMove?.(dragged.current, index);
            }
            dragged.current = null;
          }}
        >
          <Card className="flex h-full flex-col gap-2 rounded-2xl bg-field-cyan/40 p-2">
            <div className="relative">
              {preview}
              {onMove && (
                <span className="absolute top-1.5 left-1.5 grid size-7 place-items-center rounded-full bg-gray-900 text-sm font-semibold text-white">
                  {index + 1}
                </span>
              )}
            </div>
            <div className="min-w-0 px-1">
              <p className="font-medium">
                <ShortName>{file.name}</ShortName>
              </p>
              <p className="text-sm text-gray-600">{details}</p>
            </div>
            {(onMove || onRemove) && (
              <div className="mt-auto flex justify-between">
                {onMove && (
                  <>
                    <Button
                      aria-label={`Move ${file.name} earlier`}
                      className="size-11 min-w-0 p-0"
                      isDisabled={disabled || index === 0}
                      variant="ghost"
                      onClick={() => onMove(index, index - 1)}
                    >
                      <ChevronLeft aria-hidden className="size-5" />
                    </Button>
                    <Button
                      aria-label={`Move ${file.name} later`}
                      className="size-11 min-w-0 p-0"
                      isDisabled={disabled || index === files.length - 1}
                      variant="ghost"
                      onClick={() => onMove(index, index + 1)}
                    >
                      <ChevronRight aria-hidden className="size-5" />
                    </Button>
                  </>
                )}
                {onRemove && (
                  <Button
                    aria-label={`Remove ${file.name}`}
                    className="ml-auto size-11 min-w-0 p-0"
                    isDisabled={disabled}
                    variant="ghost"
                    onClick={() => onRemove(key)}
                  >
                    <X aria-hidden className="size-5" />
                  </Button>
                )}
              </div>
            )}
          </Card>
        </li>
      ))}
    </ol>
  );
}

/** A photo, small, for a <FileGrid> card. */
export function ImageThumb({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null);
  const [isBroken, setIsBroken] = useState(false);

  useEffect(() => {
    const url = URL.createObjectURL(file);

    if (image.current) image.current.src = url;

    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className="grid aspect-[3/4] place-items-center overflow-hidden rounded-xl bg-white">
      {isBroken ? (
        // Some browsers cannot show every photo, such as HEIC from an iPhone
        <span className="p-2 text-center text-sm text-gray-600">
          No preview
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- local object URL
        <img
          ref={image}
          alt=""
          className="max-h-full max-w-full object-contain"
          onError={() => setIsBroken(true)}
        />
      )}
    </div>
  );
}

/**
 * The work on the left and its panel on the right, on a large screen. On a
 * phone the panel stays at the bottom of the screen, so its button is always
 * in reach.
 */
export function ToolWorkspace({
  panel,
  action,
  children,
}: {
  panel: ReactNode;
  /** The main button. Given apart from a tall panel, only it stays at the bottom of a phone. */
  action?: ReactNode;
  children: ReactNode;
}) {
  const bar =
    'sticky bottom-0 z-10 -mx-4 mt-4 space-y-3 bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]';

  if (!action) {
    return (
      <div className="lg:grid lg:grid-cols-[1fr_20rem] lg:items-start lg:gap-8">
        <div className="space-y-4">{children}</div>
        <aside
          className={`${bar} lg:top-20 lg:bottom-auto lg:mx-0 lg:mt-0 lg:rounded-2xl lg:border lg:border-gray-200 lg:p-5`}
        >
          {panel}
        </aside>
      </div>
    );
  }

  return (
    <div className="lg:grid lg:grid-cols-[1fr_20rem] lg:items-start lg:gap-8">
      <div className="space-y-4">{children}</div>
      {/* contents on a phone: the bar sticks to the whole screen, not to the panel */}
      <aside className="contents lg:sticky lg:top-20 lg:block lg:space-y-5 lg:rounded-2xl lg:border lg:border-gray-200 lg:p-5">
        <div className="mt-6 block lg:mt-0">{panel}</div>
        <div
          className={`${bar} lg:static lg:mx-0 lg:mt-0 lg:bg-transparent lg:p-0`}
        >
          {action}
        </div>
      </aside>
    </div>
  );
}
