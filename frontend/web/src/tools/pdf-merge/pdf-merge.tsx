'use client';

import {
  ArrowDownAZ,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FileText,
  X,
} from 'lucide-react';
import { type DragEvent, useRef, useState } from 'react';

import { ErrorMessage } from '@/components/tools/error-message';
import { FilePicker } from '@/components/tools/file-picker';
import { PasswordForm } from '@/components/tools/password-form';
import { type PdfOutput, PdfResult } from '@/components/tools/pdf-result';
import { PdfThumb, type ThumbResult } from '@/components/tools/pdf-thumb';
import { ShortName } from '@/components/tools/short-name';
import { ToolPage } from '@/components/tools/tool-page';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatFileSize } from '@/lib/files';
import { loadPdf, PasswordNeeded } from '@/lib/pdf-load';

import { mergePdfs, UnreadableFile } from './merge-pdfs';

type Item = {
  key: number;
  file: File;
  pages?: number;
  isLocked?: boolean;
  password?: string;
};

/** Moves the item at `from` to `to`. */
const move = (items: Item[], from: number, to: number) => {
  const next = [...items];

  next.splice(to, 0, ...next.splice(from, 1));

  return next;
};

/**
 * Three steps that take each other's place, so nothing needs a long scroll:
 * the files, a password for a locked one, then the result.
 */
export function PDFMerge() {
  const [items, setItems] = useState<Item[]>([]);
  const [output, setOutput] = useState<PdfOutput | null>(null);
  const [asking, setAsking] = useState<{ key: number; isWrong: boolean }>();
  const [error, setError] = useState('');
  const [isWorking, setIsWorking] = useState(false);
  const nextKey = useRef(0);
  const dragged = useRef<number | null>(null);

  const change = (next: Item[]) => {
    setItems(next);
    setOutput(null);
    setError('');
  };

  const add = (files: File[]) =>
    change([
      ...items,
      ...files.map((file) => ({ key: nextKey.current++, file })),
    ]);

  const update = (key: number, part: Partial<Item>) =>
    setItems((all) =>
      all.map((item) => (item.key === key ? { ...item, ...part } : item)),
    );

  const merge = async (list = items) => {
    setError('');
    const locked = list.find((item) => item.isLocked && !item.password);

    if (locked) {
      setAsking({ key: locked.key, isWrong: false });

      return;
    }
    setIsWorking(true);
    try {
      setOutput({ ...(await mergePdfs(list)), name: 'merged.pdf' });
    } catch (reason) {
      if (reason instanceof UnreadableFile && reason.isLocked) {
        const item = list[reason.index]!;

        update(item.key, { isLocked: true, password: undefined });
        setAsking({ key: item.key, isWrong: false });
      } else {
        setError(
          reason instanceof UnreadableFile
            ? `Could not read ${reason.fileName}. It may be damaged. Remove it and try again.`
            : 'Could not join these files. Try fewer or smaller files.',
        );
      }
    }
    setIsWorking(false);
  };

  const unlock = async (key: number, password: string) => {
    const item = items.find((one) => one.key === key)!;

    setIsWorking(true);
    try {
      await loadPdf(item.file, password);
    } catch (reason) {
      setIsWorking(false);
      if (reason instanceof PasswordNeeded) {
        setAsking({ key, isWrong: true });
      } else {
        setAsking(undefined);
        setError(`Could not read ${item.file.name}. It may be damaged.`);
      }

      return;
    }
    const next = items.map((one) =>
      one.key === key ? { ...one, password } : one,
    );

    setItems(next);
    setAsking(undefined);
    setIsWorking(false);
    await merge(next);
  };

  const skip = (key: number) => {
    const next = items.filter((item) => item.key !== key);

    setItems(next);
    setAsking(undefined);
    if (next.length >= 2) void merge(next);
  };

  const asked = asking && items.find((item) => item.key === asking.key);
  const pages = items.reduce((sum, item) => sum + (item.pages ?? 0), 0);
  const lockedCount = items.filter(
    (item) => item.isLocked && !item.password,
  ).length;

  if (output) {
    return (
      <ToolPage id="pdf-merge">
        <PdfResult output={output} />
        <Button
          className="w-full"
          variant="outline"
          onClick={() => setOutput(null)}
        >
          <ArrowLeft aria-hidden className="size-5" />
          Back to your files
        </Button>
      </ToolPage>
    );
  }

  if (asked) {
    return (
      <ToolPage id="pdf-merge">
        <PasswordForm
          isDisabled={isWorking}
          isWrong={asking.isWrong}
          name={asked.file.name}
          note="Type its password to join it. The joined PDF has no password."
          skip="Leave this file out"
          onSkip={() => skip(asked.key)}
          onSubmit={(password) => void unlock(asked.key, password)}
        />
        {isWorking && (
          <p className="flex justify-center" role="status">
            <Working />
          </p>
        )}
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </ToolPage>
    );
  }

  const handleDrop = (event: DragEvent, to: number) => {
    event.preventDefault();
    if (dragged.current !== null && dragged.current !== to) {
      change(move(items, dragged.current, to));
    }
    dragged.current = null;
  };

  return (
    <ToolPage isWide={items.length > 0} id="pdf-merge">
      {items.length === 0 ? (
        <FilePicker
          accept={{ 'application/pdf': ['.pdf'] }}
          icon={FileText}
          label="Choose PDFs"
          text="Tap to choose PDFs"
          onChoose={add}
        />
      ) : (
        <div className="lg:grid lg:grid-cols-[1fr_20rem] lg:items-start lg:gap-8">
          <div className="space-y-4">
            <FilePicker
              isSmall
              accept={{ 'application/pdf': ['.pdf'] }}
              disabled={isWorking}
              icon={FileText}
              label="Choose PDFs"
              text="Add more PDFs"
              onChoose={add}
            />
            <ol
              aria-label="Chosen files, in the order they join"
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4"
            >
              {items.map((item, index) => (
                <li
                  key={item.key}
                  draggable={!isWorking}
                  className="animate-rise"
                  onDragOver={(event) => event.preventDefault()}
                  onDragStart={() => (dragged.current = index)}
                  onDrop={(event) => handleDrop(event, index)}
                >
                  <FileCard
                    count={items.length}
                    disabled={isWorking}
                    index={index}
                    item={item}
                    onMove={(to) => change(move(items, index, to))}
                    onRead={(result: ThumbResult) =>
                      update(
                        item.key,
                        typeof result === 'object'
                          ? { pages: result.pages }
                          : { isLocked: result === 'locked' },
                      )
                    }
                    onRemove={() =>
                      change(items.filter((one) => one.key !== item.key))
                    }
                  />
                </li>
              ))}
            </ol>
          </div>
          {/* Phone: stays at the bottom of the screen. Large: a side panel */}
          <aside className="sticky bottom-0 z-10 -mx-4 mt-4 space-y-3 bg-background px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] lg:top-20 lg:bottom-auto lg:mx-0 lg:mt-0 lg:rounded-2xl lg:border lg:border-gray-200 lg:p-5">
            <p className="text-sm text-gray-600" role="status">
              {items.length} {items.length === 1 ? 'file' : 'files'}
              {pages > 0 && `, ${pages} pages in all`}
              {lockedCount > 0 && `. ${lockedCount} locked`}
            </p>
            <p className="hidden text-sm text-gray-600 lg:block">
              They join in this order. Drag a file, or use its arrows, to move
              it.
            </p>
            <Button
              className="w-full"
              isDisabled={isWorking}
              variant="outline"
              onClick={() =>
                change(
                  [...items].sort((a, b) =>
                    a.file.name.localeCompare(b.file.name, undefined, {
                      numeric: true,
                    }),
                  ),
                )
              }
            >
              <ArrowDownAZ aria-hidden className="size-5" />
              Sort by name
            </Button>
            {error && <ErrorMessage>{error}</ErrorMessage>}
            <Button
              className="w-full"
              end={ArrowRight}
              isDisabled={items.length < 2 || isWorking}
              onClick={() => void merge()}
            >
              {isWorking ? (
                <Working />
              ) : items.length < 2 ? (
                'Add one more PDF'
              ) : (
                'Join into one PDF'
              )}
            </Button>
          </aside>
        </div>
      )}
    </ToolPage>
  );
}

function FileCard({
  item,
  index,
  count,
  disabled,
  onMove,
  onRemove,
  onRead,
}: {
  item: Item;
  index: number;
  count: number;
  disabled: boolean;
  onMove: (to: number) => void;
  onRemove: () => void;
  onRead: (result: ThumbResult) => void;
}) {
  const { file } = item;
  const details = [
    item.pages && `${item.pages} ${item.pages === 1 ? 'page' : 'pages'}`,
    item.isLocked && !item.password ? 'Locked' : '',
    formatFileSize(file.size),
  ].filter(Boolean);

  return (
    <Card className="flex h-full flex-col gap-2 rounded-2xl bg-field-cyan/40 p-2">
      <div className="relative">
        <PdfThumb
          key={item.password ?? ''}
          file={file}
          password={item.password}
          onRead={onRead}
        />
        <span className="absolute top-1.5 left-1.5 grid size-7 place-items-center rounded-full bg-gray-900 text-sm font-semibold text-white">
          {index + 1}
        </span>
      </div>
      <div className="min-w-0 px-1">
        <p className="font-medium">
          <ShortName>{file.name}</ShortName>
        </p>
        <p className="text-sm text-gray-600">{details.join(', ')}</p>
      </div>
      <div className="mt-auto flex justify-between">
        <Button
          aria-label={`Move ${file.name} earlier`}
          className="size-11 min-w-0 p-0"
          isDisabled={disabled || index === 0}
          variant="ghost"
          onClick={() => onMove(index - 1)}
        >
          <ChevronLeft aria-hidden className="size-5" />
        </Button>
        <Button
          aria-label={`Move ${file.name} later`}
          className="size-11 min-w-0 p-0"
          isDisabled={disabled || index === count - 1}
          variant="ghost"
          onClick={() => onMove(index + 1)}
        >
          <ChevronRight aria-hidden className="size-5" />
        </Button>
        <Button
          aria-label={`Remove ${file.name}`}
          className="size-11 min-w-0 p-0"
          isDisabled={disabled}
          variant="ghost"
          onClick={onRemove}
        >
          <X aria-hidden className="size-5" />
        </Button>
      </div>
    </Card>
  );
}
