'use client';

import {
  AArrowDown,
  AArrowUp,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  BookOpen,
  CalendarDays,
  Check,
  Copy,
  Ellipsis,
  Italic,
  type LucideIcon,
  Minus,
  PenLine,
  Plus,
  TextCursorInput,
  Trash2,
  Type,
  Underline,
} from 'lucide-react';
import { type ComponentProps, useEffect, useRef, useState } from 'react';

import { resized } from '@/components/pdf/page-marker';
import { Button } from '@/components/ui/button';
import { css, inks, type Mark, type TextMark } from '@/lib/pdf-marks';
import type { Size } from '@/lib/pdf-view';
import { cn } from '@/lib/utils';

type ToolProps = Omit<ComponentProps<typeof Button>, 'children'> & {
  icon: LucideIcon;
  /** The whole action. It has the short word in it. */
  label: string;
  /** A word under the picture. */
  children?: string;
};

function Tool({ icon: Icon, label, children, className, ...props }: ToolProps) {
  return (
    <Button
      aria-label={label}
      className={cn(
        // A tap on a disabled one lands on the bar, which keeps the keyboard open
        'w-full min-w-0 flex-col gap-0.5 rounded-xl px-0.5 py-1.5 text-xs disabled:pointer-events-none aria-pressed:bg-gray-900 aria-pressed:text-white',
        children && 'min-h-13',
        className,
      )}
      variant="ghost"
      {...props}
    >
      <Icon aria-hidden className="size-5" />
      {children}
    </Button>
  );
}

/** What can be added to a page. */
export function AddTools({
  hasSignature,
  onSign,
  onDate,
  onText,
  onTick,
  onPage,
}: {
  hasSignature: boolean;
  onSign: () => void;
  onDate: () => void;
  /** Left out for PDF Sign, with what follows. */
  onText?: () => void;
  onTick?: () => void;
  onPage?: () => void;
}) {
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-1">
      {onText && (
        <Tool icon={Type} label="Add text" onClick={onText}>
          Text
        </Tool>
      )}
      <Tool
        icon={PenLine}
        label="Sign"
        variant={onText || hasSignature ? 'ghost' : 'primary'}
        onClick={onSign}
      >
        Sign
      </Tool>
      {onTick && (
        <Tool icon={Check} label="Add tick" onClick={onTick}>
          Tick
        </Tool>
      )}
      <Tool icon={CalendarDays} label="Add today's date" onClick={onDate}>
        Date
      </Tool>
      {onPage && (
        <Tool icon={BookOpen} label="Turn or delete this page" onClick={onPage}>
          Page
        </Tool>
      )}
    </div>
  );
}

const names = Object.keys(inks) as (keyof typeof inks)[];
const capital = (word: string) => word[0].toUpperCase() + word.slice(1);

/** What can be done with the selected mark. */
export function MarkTools({
  mark,
  page,
  typing,
  onChange,
  onType,
  onMore,
  onRepeat,
  onDelete,
  onDone,
}: {
  mark: Mark;
  /** The size of the page. */
  page: Size;
  typing: boolean;
  /** Changes with the same `step` in a row are one change for Undo. */
  onChange: (mark: Mark, step?: string) => void;
  onType: () => void;
  onMore: () => void;
  /** Puts it on every page. Left out if there is only one. */
  onRepeat?: () => void;
  onDelete: () => void;
  onDone: () => void;
}) {
  const [isChoosing, setIsChoosing] = useState(false);
  const color = useRef<HTMLButtonElement>(null);
  const choices = useRef<HTMLDivElement>(null);

  // While typing, the focus stays in the text
  useEffect(() => {
    if (isChoosing && !typing) {
      choices.current!.querySelector<HTMLElement>(':checked')?.focus();
    }
  }, [isChoosing]);

  const closeChoices = () => {
    setIsChoosing(false);
    if (!typing) color.current!.focus();
  };

  const size = (by: number) =>
    resized(
      mark,
      mark.kind === 'text' ? (mark.size + by) / mark.size : 1.1 ** by,
      page,
    );
  const sizeOf = (one: Mark) =>
    one.kind === 'text'
      ? one.size
      : one.kind === 'shape'
        ? one.scale * one.shape.width
        : one.width;
  const sizer = (by: number) => ({
    // Not exactly the same at its largest, because numbers are rounded
    isDisabled: Math.abs(sizeOf(size(by)) - sizeOf(mark)) < 0.01,
    onClick: () => onChange(size(by), `size-${mark.id}`),
  });

  const isText = mark.kind === 'text';
  const now =
    mark.kind === 'picture'
      ? null
      : (names.find((name) => css(inks[name]) === css(mark.color)) ?? 'other');
  const colorButton = now && mark.kind !== 'picture' && (
    <Button
      ref={color}
      aria-expanded={isChoosing}
      aria-label={`Color: ${now}`}
      className="w-full min-w-0 rounded-xl px-0.5"
      variant="ghost"
      onClick={() => setIsChoosing(!isChoosing)}
    >
      <span
        className="size-6 rounded-full"
        style={{ backgroundColor: css(mark.color) }}
      />
    </Button>
  );
  const last = (
    <>
      <Tool icon={Trash2} label="Delete" onClick={onDelete}>
        Delete
      </Tool>
      <Tool icon={Check} label="Done" onClick={onDone}>
        Done
      </Tool>
    </>
  );
  const row = 'grid auto-cols-fr grid-flow-col gap-1';

  return (
    <div
      className="space-y-1"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && isChoosing) closeChoices();
      }}
    >
      <div className={row}>
        {isText && <LookButtons mark={mark} onChange={onChange} />}
        <Tool
          icon={isText ? AArrowDown : Minus}
          label="Smaller"
          {...sizer(-1)}
        />
        <Tool icon={isText ? AArrowUp : Plus} label="Larger" {...sizer(1)} />
        {colorButton}
      </div>
      {isChoosing && mark.kind !== 'picture' ? (
        <div ref={choices} aria-label="Color" className={row} role="radiogroup">
          {names.slice(0, isText ? 4 : 2).map((name) => (
            // The input covers its label: a tap on a label would take the focus
            <label
              key={name}
              className="relative flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold has-checked:bg-gray-100 has-focus-visible:ring-3 has-focus-visible:ring-accent"
            >
              <input
                aria-label={capital(name)}
                checked={name === now}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
                name="mark-color"
                type="radio"
                value={name}
                onChange={() => {
                  onChange({ ...mark, color: inks[name] });
                  closeChoices();
                }}
                onClick={() => name === now && closeChoices()}
              />
              <span
                className="size-5 rounded-full"
                style={{ backgroundColor: css(inks[name]) }}
              />
              {capital(name)}
            </label>
          ))}
        </div>
      ) : isText ? (
        <div className={row}>
          <Tool
            icon={TextCursorInput}
            isDisabled={typing}
            label="Type"
            onClick={onType}
          >
            Type
          </Tool>
          <AlignButton mark={mark} onChange={onChange} />
          <Tool
            icon={Ellipsis}
            isDisabled={!mark.text.trim()}
            label="More"
            onClick={onMore}
          >
            More
          </Tool>
          {last}
        </div>
      ) : (
        <div className={row}>
          {onRepeat && (
            <Tool icon={Copy} label="Put on every page" onClick={onRepeat}>
              Every page
            </Tool>
          )}
          {last}
        </div>
      )}
    </div>
  );
}

type TextProps = { mark: TextMark; onChange: (mark: Mark) => void };

const LookButtons = ({ mark, onChange }: TextProps) =>
  (
    [
      ['bold', 'Bold', Bold],
      ['italic', 'Italic', Italic],
      ['underline', 'Underline', Underline],
    ] as const
  ).map(([key, label, icon]) => (
    <Tool
      key={key}
      aria-pressed={mark[key]}
      icon={icon}
      label={label}
      onClick={() => onChange({ ...mark, [key]: !mark[key] })}
    />
  ));

const aligns = {
  left: { icon: AlignLeft, next: 'center' },
  center: { icon: AlignCenter, next: 'right' },
  right: { icon: AlignRight, next: 'left' },
} as const;

const AlignButton = ({ mark, onChange }: TextProps) => (
  <Tool
    icon={aligns[mark.align].icon}
    isDisabled={!mark.text.includes('\n')}
    label={`Align: ${mark.align}`}
    onClick={() => onChange({ ...mark, align: aligns[mark.align].next })}
  >
    Align
  </Tool>
);
