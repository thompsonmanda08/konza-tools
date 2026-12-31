import { act, renderHook } from '@testing-library/react';

import { useHistory } from '@/components/pdf/use-history';

const start = () => {
  const { result } = renderHook(() => useHistory(0));

  return {
    now: () => result.current,
    change: (next: number, step?: string) =>
      act(() => result.current.change(next, step)),
    undo: () => act(() => void result.current.undo()),
    redo: () => act(() => void result.current.redo()),
    drop: () => act(() => result.current.drop()),
  };
};

describe('useHistory', () => {
  it('goes back and forth', () => {
    const history = start();

    [1, 2, 3].forEach((next) => history.change(next));
    history.undo();
    history.undo();
    history.redo();
    expect(history.now()).toMatchObject({
      value: 2,
      canUndo: true,
      canRedo: true,
    });
  });

  it('gives the value that is current afterwards', () => {
    const { result } = renderHook(() => useHistory(0));
    let given = [NaN];

    act(() => result.current.change(1));
    act(() => void (given = [result.current.undo()]));
    act(() => void given.push(result.current.redo()));
    expect(given).toEqual([0, 1]);
  });

  it('has nothing to redo after a new change', () => {
    const history = start();

    history.change(1);
    history.undo();
    history.change(2);
    expect(history.now()).toMatchObject({ value: 2, canRedo: false });
  });

  it('takes changes of one step back together', () => {
    const history = start();

    history.change(1, 'a');
    history.change(2, 'a');
    history.undo();
    expect(history.now()).toMatchObject({ value: 0, canUndo: false });

    // Not the same step again after an undo
    history.change(3, 'a');
    history.undo();
    expect(history.now().value).toBe(0);
    history.redo();
    history.change(4, 'a');
    history.undo();
    expect(history.now().value).toBe(3);
  });

  it('drops the last step for good', () => {
    const history = start();

    history.change(1);
    history.change(2, 'a');
    history.change(3, 'a');
    history.drop();
    expect(history.now()).toMatchObject({ value: 1, canRedo: false });
  });

  it('puts something right without a step', () => {
    const { result } = renderHook(() => useHistory(0));

    act(() => result.current.change(1));
    act(() => result.current.change(2));
    act(() => void result.current.undo());
    act(() => result.current.replace(1.5));
    expect(result.current).toMatchObject({ value: 1.5, canRedo: true });
    act(() => void result.current.undo());
    expect(result.current.value).toBe(0);
  });

  it('does nothing when there is nothing to undo or redo', () => {
    const history = start();

    history.undo();
    history.redo();
    history.drop();
    expect(history.now()).toMatchObject({
      value: 0,
      canUndo: false,
      canRedo: false,
    });
  });
});
