import { fireEvent, render, screen } from '@testing-library/react';

import { FileGrid, ImageThumb } from '@/components/tools/file-grid';

const files = ['a.pdf', 'b.pdf'].map((name, key) => ({
  key,
  file: new File(['x'], name),
  details: '1 KB',
  preview: null,
}));

it('moves a file dragged with a mouse', () => {
  const onMove = vi.fn();

  render(<FileGrid files={files} label="Files" onMove={onMove} />);
  const [first, second] = screen.getAllByRole('listitem');

  fireEvent.dragStart(second!);
  fireEvent.dragOver(first!);
  fireEvent.drop(first!);
  expect(onMove).toHaveBeenCalledWith(1, 0);

  // Dropped on itself: nothing moves
  fireEvent.dragStart(first!);
  fireEvent.drop(first!);
  expect(onMove).toHaveBeenCalledTimes(1);
});

it('shows no order or buttons when the order does not matter', () => {
  render(<FileGrid files={files.slice(0, 1)} label="Files" />);
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByRole('listitem')).not.toHaveAttribute('draggable', 'true');
});

it('says when a photo cannot be shown', () => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  const { container } = render(<ImageThumb file={new File(['x'], 'a.heic')} />);

  fireEvent.error(container.querySelector('img')!);
  expect(screen.getByText('No preview')).toBeInTheDocument();
});
