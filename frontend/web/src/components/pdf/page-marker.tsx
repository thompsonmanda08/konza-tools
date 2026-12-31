'use client';

import {
  ChevronLeft,
  ChevronRight,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { PageField } from '@/components/pdf/page-field';
import { TextOnPage } from '@/components/pdf/text-on-page';
import { ErrorMessage } from '@/components/tools/error-message';
import { PhotoMark } from '@/components/pdf/photo-mark';
import { Button } from '@/components/ui/button';
import type { Field } from '@/lib/pdf-fields';
import { type Changes, css, type Mark, tick } from '@/lib/pdf-marks';
import type { PdfView, Size } from '@/lib/pdf-view';

const MIN_TAP = 44;

/** Pixels. Smaller letters are hard to read, and an iPhone zooms in by itself. */
const READABLE = 16;
/** Pixels that a finger may shake. */
const SLOP = 4;

/** The least zoom that makes this height readable. */
const zoomFor = (height: number) =>
  [1, 1.5, 2, 3].find((zoom) => height * zoom >= READABLE) ?? 4;

const nameOf = (mark: Mark) => {
  if (mark.kind === 'picture') return 'Picture';
  if (mark.kind === 'text') return mark.text || 'Empty text';

  return mark.shape === tick ? 'Tick' : 'Signature';
};

/** Width and height in points. Text is measured on the screen. */
const boxOf = (mark: Mark, element: HTMLElement | null, scale: number) => {
  if (mark.kind === 'picture') return mark;
  if (mark.kind === 'shape') {
    return {
      width: mark.shape.width * mark.scale,
      height: mark.shape.height * mark.scale,
    };
  }

  return {
    width: (element?.offsetWidth ?? 0) / scale,
    height: (element?.offsetHeight ?? 0) / scale,
  };
};

const between = (value: number, max: number, min = 0) =>
  Math.max(min, Math.min(value, max));

/** A mark that is so many times as large, within limits. */
export function resized(mark: Mark, by: number, page: Size): Mark {
  if (mark.kind === 'text') {
    return { ...mark, size: between(Math.round(mark.size * by), 48, 6) };
  }
  const { width, height } = boxOf(mark, null, 1);
  const most = Math.min(page.width / width, page.height / height);
  const times = between(by, most, Math.min(10 / width, most));

  return mark.kind === 'shape'
    ? { ...mark, scale: mark.scale * times }
    : { ...mark, width: width * times, height: height * times };
}

/** One page of a PDF, with marks to move and fields to fill in. */
export function PageMarker({
  view,
  pages,
  page,
  turn,
  marks,
  selected,
  values,
  zoom,
  typing,
  disabled,
  onPage,
  onSize,
  onSelect,
  onMarks,
  onFit,
  onZoom,
  onTyping,
  onValue,
}: {
  view: PdfView;
  /** The pages that are left, by their number in the file. */
  pages: number[];
  page: number;
  turn: number;
  marks: Mark[];
  /** Id of a mark. */
  selected: number | null;
  /** Null when the form's own fields are not offered. */
  values: Changes['values'] | null;
  zoom: number;
  /** The selected text is being typed. */
  typing: boolean;
  disabled: boolean;
  onPage: (page: number) => void;
  onSize: (size: Size) => void;
  onSelect: (id: number | null) => void;
  /** Changes with the same `step` in a row are one change for Undo. */
  onMarks: (marks: Mark[], step?: string) => void;
  /** A text went over the edge and was moved back. No change for Undo. */
  onFit: (marks: Mark[]) => void;
  onZoom: (zoom: number) => void;
  onTyping: (typing: boolean) => void;
  onValue: (name: string, value: string) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const elements = useRef(new Map<number, HTMLElement>());
  const drag = useRef<{
    x: number;
    y: number;
    mark: Mark;
    /** Its size at the start. */
    box: Size;
    isResizing: boolean;
    hasMoved: boolean;
  }>(null);
  /** Set while a finger or mouse taps, and not for the keyboard. */
  const tap = useRef<{ canType: boolean }>(null);
  /** The mark that gets the focus back after typing. */
  const refocus = useRef<number>(null);
  const [moved, setMoved] = useState<Mark | null>(null);
  const [room, setRoom] = useState(0);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<{
    view: PdfView;
    page: number;
    turn: number;
    size: Size;
    fields: Field[];
  } | null>(null);
  const hasFields = values !== null;

  useLayoutEffect(() => {
    const element = frame.current!;
    const measure = () => setRoom(element.clientWidth);
    const observer = new ResizeObserver(measure);

    measure();
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let stopped = false;

    Promise.all([
      view.size(page, turn),
      hasFields ? view.fields(page, turn) : [],
    ]).then(
      ([size, fields]) => {
        if (stopped) return;
        setError('');
        setOpen({ view, page, turn, size, fields });
        onSize(size);
      },
      () => !stopped && setError('Could not show this page.'),
    );

    return () => {
      stopped = true;
    };
  }, [view, page, turn, hasFields]);

  // Marks and fields of one page must never lie over another
  const shown =
    open?.view === view && open.page === page && open.turn === turn
      ? open
      : null;
  const width = room * zoom;
  const scale = shown ? width / shown.size.width : 1;

  useEffect(() => {
    if (!shown || !width || !canvas.current) return;
    let stopped = false;

    view
      .draw(canvas.current, page, turn, width, !hasFields)
      .catch(() => !stopped && setError('Could not show this page.'));

    return () => {
      stopped = true;
    };
  }, [shown, width]);

  // A new mark may be outside the part that is on the screen
  useEffect(() => {
    // Not under the finger that is about to drag it
    if (selected === null || !shown || drag.current) return;
    elements.current
      .get(selected)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected, shown, typing, width]);

  const chosen = marks.find(({ id }) => id === selected);
  const letters = chosen?.kind === 'text' ? chosen.size : 0;

  useEffect(() => {
    if (typing && shown && letters * scale < READABLE) {
      onZoom(zoomFor((letters * scale) / zoom));
    }
  }, [typing, shown, letters, room]);

  // Only the browser knows how wide a text is
  useLayoutEffect(() => {
    if (!shown || disabled || drag.current) return;
    const { size } = shown;
    const fitting = marks.map((mark) => {
      const element = elements.current.get(mark.id);

      if (
        mark.kind !== 'text' ||
        mark.page !== page ||
        !element ||
        (typing && mark.id === selected)
      ) {
        return mark;
      }
      const box = boxOf(mark, element, scale);
      const left = between(mark.left, size.width - box.width);
      const top = between(mark.top, size.height - box.height);

      // The browser rounds, so a little less than two points is no difference
      return mark.left - left < 2 && mark.top - top < 2
        ? mark
        : { ...mark, left, top };
    });

    if (fitting.some((mark, index) => mark !== marks[index])) onFit(fitting);
  }, [marks, typing, shown, scale, disabled]);

  const place = pages.indexOf(page);

  const change = (next: Mark, step?: string) => {
    const element = elements.current.get(next.id) ?? null;
    const box = boxOf(next, element, scale);
    const { size } = shown!;

    onMarks(
      marks.map((mark) =>
        mark.id === next.id
          ? {
              ...next,
              left: between(next.left, size.width - box.width),
              top: between(next.top, size.height - box.height),
            }
          : mark,
      ),
      step,
    );
  };

  const handleMove = (mark: Mark, event: PointerEvent<HTMLElement>) => {
    if (!drag.current) return;
    const { x, y, mark: start, isResizing } = drag.current;
    const [right, down] = [event.clientX - x, event.clientY - y];

    if (!drag.current.hasMoved && Math.hypot(right, down) < SLOP) return;
    drag.current.hasMoved = true;
    if (tap.current) tap.current.canType = false;
    if (isResizing) {
      const box = drag.current.box;
      // Along the longer side, where a finger is more exact
      const by =
        box.width >= box.height
          ? right / scale / box.width
          : down / scale / box.height;

      setMoved(resized(start, Math.max(0, 1 + by), shown!.size));

      return;
    }
    const box = boxOf(mark, event.currentTarget, scale);

    setMoved({
      ...start,
      left: between(start.left + right / scale, shown!.size.width - box.width),
      top: between(start.top + down / scale, shown!.size.height - box.height),
    });
  };

  const startDrag = (
    mark: Mark,
    event: PointerEvent<HTMLElement>,
    isResizing = false,
  ) => {
    if (drag.current) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      mark,
      box: boxOf(mark, elements.current.get(mark.id)!, scale),
      isResizing,
      hasMoved: false,
    };
  };

  const handleDrop = () => {
    if (moved) change(moved);
    drag.current = null;
    setMoved(null);
  };

  const handleKey = (mark: Mark, event: KeyboardEvent) => {
    const [x, y] =
      {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      }[event.key] ?? [];

    if (x === undefined || y === undefined) return;
    event.preventDefault();
    const far = event.shiftKey ? 10 : 1;

    change(
      { ...mark, left: mark.left + x * far, top: mark.top + y * far },
      `keys-${mark.id}`,
    );
  };

  /** A tap on the page does not always take the focus away on a phone. */
  const stopTyping = () => {
    if (typing) (document.activeElement as HTMLElement | null)?.blur();
  };

  return (
    <div className="space-y-3">
      <div
        ref={frame}
        aria-label={`Page ${place + 1}`}
        className="overflow-x-auto rounded-xl border-2 border-control bg-white"
        role="group"
      >
        <div
          className="relative overflow-hidden"
          style={{
            width,
            height: shown ? shown.size.height * scale : width * 1.41,
          }}
        >
          <canvas
            ref={canvas}
            aria-hidden
            className="size-full"
            hidden={!shown}
            onClick={() => {
              stopTyping();
              onSelect(null);
            }}
          />
          {shown?.fields.map((field, index) => (
            <PageField
              key={index}
              disabled={disabled}
              field={field}
              scale={scale}
              value={values?.[field.name] ?? field.value}
              onChange={(value) => onValue(field.name, value)}
              onFocus={() => {
                // Too small to read what is typed
                if (field.height * scale < READABLE) {
                  onZoom(zoomFor((field.height * scale) / zoom));
                }
              }}
            />
          ))}
          {shown &&
            marks
              .filter((mark) => mark.page === page)
              .map((mark) => {
                const at = moved?.id === mark.id ? moved : mark;
                const box = boxOf(at, null, scale);
                const isSelected = mark.id === selected;
                const isTyping = typing && isSelected && at.kind === 'text';
                const shared = {
                  ref: (element: HTMLElement | null) => {
                    if (!element) return void elements.current.delete(mark.id);
                    elements.current.set(mark.id, element);
                    if (refocus.current === mark.id && !isTyping) {
                      refocus.current = null;
                      element.focus();
                    }
                  },
                  style: {
                    left: at.left * scale,
                    top: at.top * scale,
                    ...(at.kind !== 'text' && {
                      width: box.width * scale,
                      height: box.height * scale,
                    }),
                  },
                };
                const words = at.kind === 'text' && (
                  <TextOnPage
                    isTyping={isTyping}
                    mark={at}
                    scale={scale}
                    onEnd={() => onTyping(false)}
                    onText={(text) =>
                      onMarks(
                        marks.map((other) =>
                          other.id === mark.id ? { ...at, text } : other,
                        ),
                      )
                    }
                  />
                );

                if (isTyping) {
                  return (
                    <div
                      key={mark.id}
                      {...shared}
                      className="absolute scroll-mt-20 scroll-mb-40 outline-2 outline-offset-2 outline-accent"
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') refocus.current = mark.id;
                      }}
                    >
                      {words}
                    </div>
                  );
                }

                return (
                  <button
                    key={mark.id}
                    {...shared}
                    aria-label={nameOf(mark)}
                    aria-pressed={isSelected}
                    className="absolute scroll-mt-20 scroll-mb-40 touch-none outline-2 outline-offset-2 outline-transparent outline-dashed select-none focus-visible:outline-accent aria-pressed:outline-accent"
                    disabled={disabled}
                    type="button"
                    onClick={() => {
                      const canType = tap.current?.canType ?? true;

                      tap.current = null;
                      onSelect(mark.id);
                      if (mark.kind === 'text' && canType) onTyping(true);
                    }}
                    onKeyDown={(event) => handleKey(mark, event)}
                    onLostPointerCapture={handleDrop}
                    onPointerDown={(event) => {
                      if (drag.current) return;
                      tap.current = { canType: isSelected };
                      stopTyping();
                      startDrag(mark, event);
                      onSelect(mark.id);
                    }}
                    onPointerMove={(event) => handleMove(mark, event)}
                    onPointerUp={handleDrop}
                  >
                    {/* Room for a finger around a small mark */}
                    <span
                      className="absolute top-1/2 left-1/2 size-full -translate-1/2"
                      style={{ minWidth: MIN_TAP, minHeight: MIN_TAP }}
                    />
                    {at.kind === 'shape' && (
                      <svg
                        aria-hidden
                        className="size-full"
                        viewBox={`0 0 ${at.shape.width} ${at.shape.height}`}
                      >
                        <path d={at.shape.path} fill={css(at.color)} />
                      </svg>
                    )}
                    {at.kind === 'picture' && (
                      <PhotoMark picture={at.picture} />
                    )}
                    {words}
                    {isSelected && (
                      // Mostly outside, so that a small mark can still be moved
                      <span
                        aria-hidden
                        className="absolute top-full left-full -mt-2 -ml-2 size-11 cursor-nwse-resize"
                        data-testid="resize"
                        onPointerDown={(event) => {
                          tap.current = { canType: false };
                          startDrag(mark, event, true);
                        }}
                      >
                        <span className="block size-4 rounded-full border-2 border-white bg-accent" />
                      </span>
                    )}
                  </button>
                );
              })}
        </div>
      </div>
      {error && <ErrorMessage>{error}</ErrorMessage>}

      <div className="flex items-center justify-between gap-2">
        <Button
          aria-label="Previous page"
          className="min-w-11 px-3"
          isDisabled={place <= 0}
          variant="outline"
          onClick={() => onPage(pages[place - 1])}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <label className="flex items-center gap-2 text-base">
          Page
          <input
            key={`${page}-${pages.length}`}
            aria-label="Page"
            className="h-11 w-16 rounded-xl border-2 border-control bg-white text-center text-base focus:border-accent focus:outline-hidden"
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
        <Button
          aria-label="Next page"
          className="min-w-11 px-3"
          isDisabled={place >= pages.length - 1}
          variant="outline"
          onClick={() => onPage(pages[place + 1])}
        >
          <ChevronRight aria-hidden />
        </Button>
        <Button
          aria-label={zoom > 1 ? 'Zoom out' : 'Zoom in'}
          className="min-w-11 px-3"
          variant="outline"
          onClick={() => onZoom(zoom > 1 ? 1 : 2)}
        >
          {zoom > 1 ? <ZoomOut aria-hidden /> : <ZoomIn aria-hidden />}
        </Button>
      </div>

      {chosen && chosen.page === page && shown && (
        <div className="flex items-center gap-3">
          <Button
            isDisabled={disabled}
            variant="outline"
            onClick={() => {
              onSelect(null);
              onMarks(marks.filter(({ id }) => id !== chosen.id));
            }}
          >
            <Trash2 aria-hidden />
            Remove
          </Button>
        </div>
      )}
    </div>
  );
}
