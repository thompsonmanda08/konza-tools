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
import { ErrorMessage } from '@/components/tools/error-message';
import { PhotoMark } from '@/components/pdf/photo-mark';
import { Button } from '@/components/ui/button';
import type { Field } from '@/lib/pdf-fields';
import { FONT_NAME } from '@/lib/pdf-font';
import {
  type Changes,
  type Ink,
  inks,
  LINE_HEIGHT,
  type Mark,
  tick,
} from '@/lib/pdf-marks';
import type { PdfView, Size } from '@/lib/pdf-view';

const MIN_TAP = 44;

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

const between = (value: number, max: number) =>
  Math.max(0, Math.min(value, max));

/** One page of a PDF, with marks to move and fields to fill in. */
export function PageMarker({
  view,
  pages,
  page,
  turn,
  marks,
  ink,
  selected,
  values,
  disabled,
  onPage,
  onSize,
  onSelect,
  onMarks,
  onValue,
}: {
  view: PdfView;
  /** The pages that are left, by their number in the file. */
  pages: number[];
  page: number;
  turn: number;
  marks: Mark[];
  ink: Ink;
  /** Id of a mark. */
  selected: number | null;
  /** Null when the form's own fields are not offered. */
  values: Changes['values'] | null;
  disabled: boolean;
  onPage: (page: number) => void;
  onSize: (size: Size) => void;
  onSelect: (id: number | null) => void;
  /** Changes with the same `step` in a row are one change for Undo. */
  onMarks: (marks: Mark[], step?: string) => void;
  onValue: (name: string, value: string) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  const drag = useRef<{ x: number; y: number; left: number; top: number }>(
    null,
  );
  const [moved, setMoved] = useState<Mark | null>(null);
  const [room, setRoom] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);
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
  const width = isZoomed ? room * 2 : room;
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
    buttons.current
      .get(selected)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected, shown]);

  const chosen = marks.find(({ id }) => id === selected);
  const place = pages.indexOf(page);

  const change = (next: Mark, step?: string) => {
    const element = buttons.current.get(next.id) ?? null;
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

  const handleMove = (mark: Mark, event: PointerEvent<HTMLButtonElement>) => {
    if (!drag.current) return;
    const { x, y, left, top } = drag.current;
    const box = boxOf(mark, event.currentTarget, scale);

    setMoved({
      ...mark,
      left: between(
        left + (event.clientX - x) / scale,
        shown!.size.width - box.width,
      ),
      top: between(
        top + (event.clientY - y) / scale,
        shown!.size.height - box.height,
      ),
    });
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

  /** The slider: letter height for text, width for the rest. */
  const resize = (mark: Mark, to: number) => {
    const step = `size-${mark.id}`;

    if (mark.kind === 'text') change({ ...mark, size: to }, step);
    else if (mark.kind === 'shape') {
      change({ ...mark, scale: to / mark.shape.width }, step);
    } else {
      const height = (to * mark.height) / mark.width;

      change({ ...mark, width: to, height }, step);
    }
  };

  const color = `rgb(${inks[ink].map((part) => part * 255).join(' ')})`;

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
            onClick={() => onSelect(null)}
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
                if (field.height * scale < 16) setIsZoomed(true);
              }}
            />
          ))}
          {shown &&
            marks
              .filter((mark) => mark.page === page)
              .map((mark) => {
                const at = moved?.id === mark.id ? moved : mark;
                const box = boxOf(at, null, scale);
                const isText = at.kind === 'text';

                return (
                  <button
                    key={mark.id}
                    ref={(element) => {
                      if (element) buttons.current.set(mark.id, element);
                      else buttons.current.delete(mark.id);
                    }}
                    aria-label={nameOf(mark)}
                    aria-pressed={mark.id === selected}
                    className="absolute scroll-mt-20 scroll-mb-40 touch-none outline-2 outline-offset-2 outline-transparent outline-dashed select-none focus-visible:outline-accent aria-pressed:outline-accent"
                    disabled={disabled}
                    style={{
                      left: at.left * scale,
                      top: at.top * scale,
                      width: isText ? undefined : box.width * scale,
                      height: isText ? undefined : box.height * scale,
                    }}
                    type="button"
                    onClick={() => onSelect(mark.id)}
                    onKeyDown={(event) => handleKey(mark, event)}
                    onLostPointerCapture={handleDrop}
                    onPointerDown={(event) => {
                      if (drag.current) return;
                      event.currentTarget.setPointerCapture?.(event.pointerId);
                      drag.current = {
                        x: event.clientX,
                        y: event.clientY,
                        left: mark.left,
                        top: mark.top,
                      };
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
                        <path d={at.shape.path} fill={color} />
                      </svg>
                    )}
                    {at.kind === 'picture' && (
                      <PhotoMark picture={at.picture} />
                    )}
                    {at.kind === 'text' && (
                      <span
                        className="block text-left whitespace-pre"
                        style={{
                          color,
                          fontFamily: `"${FONT_NAME}", Arial, sans-serif`,
                          fontSize: at.size * scale,
                          fontWeight: 400,
                          letterSpacing: at.spacing * scale,
                          lineHeight: LINE_HEIGHT,
                          opacity: at.text ? 1 : 0.5,
                          // The PDF's baseline is a little lower than the browser's
                          position: 'relative',
                          top: '0.054em',
                        }}
                      >
                        {at.text || 'Your text'}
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
          aria-label={isZoomed ? 'Zoom out' : 'Zoom in'}
          className="min-w-11 px-3"
          variant="outline"
          onClick={() => setIsZoomed(!isZoomed)}
        >
          {isZoomed ? <ZoomOut aria-hidden /> : <ZoomIn aria-hidden />}
        </Button>
      </div>

      {chosen && chosen.page === page && shown && (
        <div className="flex items-center gap-3">
          <label className="flex min-h-11 flex-1 items-center gap-3 text-sm font-medium">
            Size
            <input
              className="min-w-0 flex-1 accent-gray-900"
              disabled={disabled}
              max={chosen.kind === 'text' ? 48 : Math.floor(shown.size.width)}
              min={chosen.kind === 'text' ? 6 : 10}
              type="range"
              value={
                chosen.kind === 'text'
                  ? chosen.size
                  : boxOf(chosen, null, 1).width
              }
              onChange={(event) => resize(chosen, Number(event.target.value))}
            />
          </label>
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
