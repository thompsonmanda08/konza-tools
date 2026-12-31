import { useState } from 'react';

type History<T> = { past: T[]; value: T; future: T[]; step?: string };

/** A value with Undo and Redo. */
export function useHistory<T>(start: T) {
  const [history, setHistory] = useState<History<T>>({
    past: [],
    value: start,
    future: [],
  });
  const { past, value, future, step: lastStep } = history;

  const undo = () => {
    if (past.length === 0) return value;
    const before = past[past.length - 1];

    setHistory({
      past: past.slice(0, -1),
      value: before,
      future: [value, ...future],
    });

    return before;
  };

  const redo = () => {
    if (future.length === 0) return value;
    const [after, ...rest] = future;

    setHistory({ past: [...past, value], value: after, future: rest });

    return after;
  };

  return {
    value,
    /** Changes with the same `step` in a row are taken back together. */
    change: (next: T, step?: string) =>
      setHistory({
        past: step && step === lastStep ? past : [...past, value],
        value: next,
        future: [],
        step,
      }),
    /** Puts the value right. This is no step for Undo. */
    replace: (next: T) => setHistory({ ...history, value: next }),
    /** Gives the value that is current afterwards. */
    undo,
    redo,
    /** Goes back to before the last step, and leaves nothing to redo. */
    drop: () => {
      if (past.length > 0) {
        setHistory({
          past: past.slice(0, -1),
          value: past.at(-1)!,
          future: [],
        });
      }
    },
    canUndo: past.length > 0,
    canRedo: future.length > 0,
  };
}
