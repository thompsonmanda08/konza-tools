import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { SignaturePad } from '@/components/pdf/signature-pad';
import { type Stroke, toShape } from '@/lib/signature';

const line = (from: number, y: number): Stroke =>
  Array.from({ length: 20 }, (_, i) => [from + i * 5, y + Math.sin(i) * 10]);

describe('toShape', () => {
  it('cuts the drawing to its edges', async () => {
    const shape = await toShape([line(100, 50), line(120, 90)]);
    const numbers = shape!.path.match(/[\d.-]+/g)!.map(Number);
    const xs = numbers.filter((_, i) => i % 2 === 0);
    const ys = numbers.filter((_, i) => i % 2 === 1);

    expect(shape!.path.match(/Z/g)).toHaveLength(2);
    expect(Math.min(...xs)).toBeCloseTo(0, 1);
    expect(Math.min(...ys)).toBeCloseTo(0, 1);
    expect(Math.max(...xs)).toBeCloseTo(shape!.width, 1);
    expect(Math.max(...ys)).toBeCloseTo(shape!.height, 1);
    expect(shape!.width).toBeGreaterThan(110);
  });

  it('makes nothing of an empty pad or a tap', async () => {
    expect(await toShape([])).toBeNull();
    expect(await toShape([[[10, 10]]])).toBeNull();
    expect(
      await toShape([
        [
          [10, 10],
          [11, 10],
        ],
      ]),
    ).toBeNull();
  });
});

describe('SignaturePad', () => {
  const use = () => screen.getByRole('button', { name: 'Use this signature' });
  const down = (x: number, y: number, pointerId = 1) =>
    fireEvent.pointerDown(screen.getByRole('img'), {
      clientX: x,
      clientY: y,
      pointerId,
    });
  const move = (x: number, y: number, pointerId = 1) =>
    fireEvent.pointerMove(screen.getByRole('img'), {
      clientX: x,
      clientY: y,
      pointerId,
    });

  it('hands over a drawing, but not a tap', async () => {
    const onDone = vi.fn();

    render(<SignaturePad onDone={onDone} />);
    down(10, 10);
    fireEvent.pointerUp(screen.getByRole('img'), { pointerId: 1 });
    expect(use()).toBeDisabled();

    down(10, 10);
    down(300, 90, 2); // a palm
    move(300, 95, 2);
    move(60, 30);
    move(90, 20);
    expect(use()).toBeEnabled();
    await userEvent.click(use());
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    // The palm is not in it
    expect(onDone.mock.calls[0][0].width).toBeLessThan(100);

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(use()).toBeDisabled();
  });
});
