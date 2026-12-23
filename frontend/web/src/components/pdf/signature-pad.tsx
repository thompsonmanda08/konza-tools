'use client';

import { type PointerEvent, useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import type { Shape } from '@/lib/pdf-marks';
import {
  hasLine,
  outline,
  type Stroke,
  toPath,
  toShape,
} from '@/lib/signature';

/** A box to sign in with a finger, a pen or a mouse. */
export function SignaturePad({ onDone }: { onDone: (shape: Shape) => void }) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [path, setPath] = useState('');
  const pointer = useRef<number | null>(null);

  useEffect(() => {
    let stopped = false;

    void outline(strokes).then(
      (outlines) => !stopped && setPath(toPath(outlines)),
    );

    return () => {
      stopped = true;
    };
  }, [strokes]);

  const pointsOf = (event: PointerEvent<SVGSVGElement>): Stroke => {
    const box = event.currentTarget.getBoundingClientRect();
    // Several points for each picture on the screen, for a smooth line
    const all = event.nativeEvent.getCoalescedEvents?.() ?? [];

    return (all.length > 0 ? all : [event]).map(({ clientX, clientY }) => [
      clientX - box.left,
      clientY - box.top,
    ]);
  };

  const handleEnd = (event: PointerEvent) => {
    if (event.pointerId === pointer.current) pointer.current = null;
  };

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">Draw your signature</p>
      <svg
        aria-label="Draw your signature"
        className="h-50 w-full touch-none rounded-xl border-2 border-control bg-white select-none"
        role="img"
        onPointerCancel={handleEnd}
        onPointerDown={(event) => {
          if (pointer.current !== null) return; // a second finger, or a palm
          pointer.current = event.pointerId;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          const points = pointsOf(event);

          setStrokes((previous) => [...previous, points]);
        }}
        onPointerMove={(event) => {
          if (event.pointerId !== pointer.current) return;
          const points = pointsOf(event);

          setStrokes((previous) => [
            ...previous.slice(0, -1),
            [...previous[previous.length - 1], ...points],
          ]);
        }}
        onPointerUp={handleEnd}
      >
        <line
          className="stroke-gray-300"
          strokeWidth="2"
          x1="6%"
          x2="94%"
          y1="75%"
          y2="75%"
        />
        <path className="fill-gray-900" d={path} />
      </svg>
      <div className="flex flex-wrap gap-2">
        <Button
          className="flex-auto"
          isDisabled={!hasLine(strokes)}
          onClick={async () => {
            const shape = await toShape(strokes);

            if (shape) onDone(shape);
          }}
        >
          Use this signature
        </Button>
        <Button
          isDisabled={strokes.length === 0}
          variant="outline"
          onClick={() => setStrokes([])}
        >
          Clear
        </Button>
      </div>
    </div>
  );
}
