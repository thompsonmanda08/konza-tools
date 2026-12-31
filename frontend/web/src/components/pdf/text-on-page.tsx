'use client';

import { type CSSProperties, useEffect, useRef } from 'react';

import { faceFor, fontStyle, loadFont } from '@/lib/pdf-font';
import { css, LINE_HEIGHT, type TextMark, UNDERLINE } from '@/lib/pdf-marks';

/** An added text as it will be saved, or being typed. */
export function TextOnPage({
  mark,
  scale,
  isTyping,
  onFont,
  onText,
  onEnd,
}: {
  mark: TextMark;
  /** Pixels for each point. */
  scale: number;
  isTyping: boolean;
  /** Its font has arrived, so its width may differ. */
  onFont: () => void;
  onText: (text: string) => void;
  /** Escape was pressed, or the focus went elsewhere. */
  onEnd: () => void;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const { text, size, spacing, align, underline, color } = mark;
  const face = faceFor(text, mark);
  const { serif, bold, italic } = face;

  useEffect(() => {
    // Shows the text as it will be saved. Saving says it if this fails
    if (serif) return;
    loadFont({ serif, bold, italic })
      .then(() => document.fonts?.ready)
      .then(onFont, () => {});
  }, [serif, bold, italic]);

  useEffect(() => {
    if (!isTyping) return;
    area.current!.focus();
    area.current!.setSelectionRange(text.length, text.length);
  }, [isTyping]);

  const look: CSSProperties = {
    ...fontStyle(face),
    color: css(color),
    fontSize: size * scale,
    letterSpacing: spacing * scale,
    lineHeight: LINE_HEIGHT,
    textAlign: align,
    textDecorationLine: underline ? 'underline' : 'none',
    textDecorationSkipInk: 'none',
    textDecorationThickness: `${UNDERLINE.height}em`,
    textUnderlineOffset: `${UNDERLINE.gap}em`,
    whiteSpace: 'pre',
  };

  return (
    <span
      className="relative block"
      // The PDF's baseline is a little lower than the browser's
      style={{ fontSize: size * scale, top: serif ? '0.0625em' : '0.054em' }}
    >
      <span
        aria-hidden={isTyping || undefined}
        className="block"
        style={{
          ...look,
          opacity: text ? 1 : 0.5,
          visibility: isTyping ? 'hidden' : undefined,
        }}
      >
        {text || 'Your text'}
        {/* Or a last line that is empty would have no height */}
        {text.endsWith('\n') && '\u200b'}
      </span>
      {isTyping && (
        <textarea
          ref={area}
          aria-label="Text"
          autoComplete="off"
          // Two pixels wider at each side, for the cursor
          className="absolute inset-y-0 -left-0.5 block w-[calc(100%+4px)] resize-none overflow-hidden bg-transparent px-0.5 outline-hidden placeholder:text-gray-500"
          placeholder="Your text"
          rows={1}
          spellCheck={false}
          style={look}
          value={text}
          onBlur={(event) => {
            // Another window took the focus, and will give it back
            if (document.activeElement !== event.target) onEnd();
          }}
          onChange={(event) => onText(event.target.value)}
          onKeyDown={(event) => {
            // Or Escape was for a word that a keyboard is still making
            if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
              onEnd();
            }
          }}
        />
      )}
    </span>
  );
}
