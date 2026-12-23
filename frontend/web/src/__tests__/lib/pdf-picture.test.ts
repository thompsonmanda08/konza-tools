import { whiten } from '@/lib/pdf-picture';

const image = (...colors: number[][]) =>
  ({
    data: new Uint8ClampedArray(colors.flatMap((c) => [...c, 255])),
  }) as unknown as ImageData;

describe('whiten', () => {
  it('makes gray paper white and keeps the ink', () => {
    const photo = image(
      ...Array.from({ length: 20 }, (_, i) => [170 + i, 168 + i, 160 + i]),
      [20, 30, 120],
      [180, 40, 50],
    );

    whiten(photo);
    const { data } = photo;

    expect([...data.slice(0, 4)]).toEqual([255, 255, 255, 255]);
    expect(data[20 * 4]).toBeLessThan(50);
    expect(data[20 * 4 + 2]).toBeLessThan(200);
    expect(data[21 * 4 + 1]).toBeLessThan(80);
  });

  it('leaves a dark photo alone', () => {
    const photo = image([30, 30, 30], [60, 50, 40], [80, 80, 80]);
    const before = [...photo.data];

    whiten(photo);
    expect([...photo.data]).toEqual(before);
  });
});
