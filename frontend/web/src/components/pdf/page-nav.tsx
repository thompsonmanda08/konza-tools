'use client';

import {
  ChevronLeft,
  ChevronRight,
  type LucideIcon,
  Redo2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

import { Button } from '@/components/ui/button';

function Step({
  icon: Icon,
  label,
  isDisabled,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  isDisabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      aria-label={label}
      className="min-w-11 rounded-xl px-0"
      isDisabled={isDisabled}
      variant="ghost"
      onClick={onClick}
    >
      <Icon aria-hidden className="size-5" />
    </Button>
  );
}

/** Which page is shown, how large, and Undo and Redo. */
export function PageNav({
  pages,
  page,
  zoom,
  canUndo,
  canRedo,
  onPage,
  onZoom,
  onUndo,
  onRedo,
}: {
  /** The pages that are left, by their number in the file. */
  pages: number[];
  page: number;
  zoom: number;
  canUndo: boolean;
  canRedo: boolean;
  onPage: (page: number) => void;
  onZoom: (zoom: number) => void;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const place = pages.indexOf(page);

  return (
    <div className="flex items-center justify-between">
      <Step
        icon={ChevronLeft}
        isDisabled={place <= 0}
        label="Previous page"
        onClick={() => onPage(pages[place - 1])}
      />
      <label className="flex items-center gap-1 text-sm whitespace-nowrap">
        <input
          key={`${page}-${pages.length}`}
          aria-label="Page"
          className="h-11 w-11 rounded-xl border-2 border-control bg-white text-center text-base focus:border-accent focus:outline-hidden"
          defaultValue={place + 1}
          inputMode="numeric"
          onBlur={(event) => {
            const wanted = pages[Number(event.target.value) - 1];

            if (wanted) onPage(wanted);
            else event.target.value = String(place + 1);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
        />
        of {pages.length}
      </label>
      <Step
        icon={ChevronRight}
        isDisabled={place >= pages.length - 1}
        label="Next page"
        onClick={() => onPage(pages[place + 1])}
      />
      <Step
        icon={zoom > 1 ? ZoomOut : ZoomIn}
        label={zoom > 1 ? 'Zoom out' : 'Zoom in'}
        onClick={() => onZoom(zoom > 1 ? 1 : 2)}
      />
      <Step icon={Undo2} isDisabled={!canUndo} label="Undo" onClick={onUndo} />
      <Step icon={Redo2} isDisabled={!canRedo} label="Redo" onClick={onRedo} />
    </div>
  );
}
