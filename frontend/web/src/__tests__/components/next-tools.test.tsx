import { render, screen, within } from '@testing-library/react';

import { NextTools } from '@/components/tools/next-tools';
import { PdfThumb } from '@/components/tools/pdf-thumb';
import { openPdf, PasswordNeeded } from '@/lib/pdf-view';

let path = '/pdf-merge';

vi.mock('next/navigation', () => ({ usePathname: () => path }));
vi.mock('@/lib/pdf-view', async (original) => ({
  ...(await original<typeof import('@/lib/pdf-view')>()),
  openPdf: vi.fn(),
}));

describe('NextTools', () => {
  it('offers the other ready tools of the same kind', () => {
    render(<NextTools />);
    const names = within(screen.getByRole('navigation'))
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));

    expect(names).toContain('/pdf-split');
    expect(names).not.toContain('/pdf-merge');
    expect(names).not.toContain('/image-compress');
  });

  it('shows nothing outside a tool', () => {
    path = '/';
    const { container } = render(<NextTools />);

    expect(container).toBeEmptyDOMElement();
    path = '/pdf-merge';
  });
});

describe('PdfThumb', () => {
  const file = new File(['x'], 'a.pdf');

  it('draws the first page and counts the pages', async () => {
    const draw = vi.fn(async () => {});
    const close = vi.fn(async () => {});
    const onRead = vi.fn();

    vi.mocked(openPdf).mockResolvedValue({
      pageCount: 3,
      draw,
      close,
    } as never);
    const { container } = render(<PdfThumb file={file} onRead={onRead} />);

    await vi.waitFor(() => expect(onRead).toHaveBeenCalledWith({ pages: 3 }));
    expect(draw).toHaveBeenCalledWith(expect.anything(), 1, 0, 160, true);
    expect(close).toHaveBeenCalled();
    expect(container.querySelector('canvas')).not.toHaveAttribute('hidden');
  });

  it.each([
    [new PasswordNeeded(), 'locked'],
    [new Error('bad'), 'failed'],
  ])('says when it cannot open: %s', async (reason, result) => {
    const onRead = vi.fn();

    vi.mocked(openPdf).mockRejectedValue(reason);
    const { container } = render(<PdfThumb file={file} onRead={onRead} />);

    await vi.waitFor(() => expect(onRead).toHaveBeenCalledWith(result));
    expect(container.querySelector('canvas')).toHaveAttribute('hidden');
  });
});
