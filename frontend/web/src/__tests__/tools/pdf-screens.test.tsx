import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import PDFConvertPage from '@/app/(tools)/pdf-convert/page';
import PDFMergePage from '@/app/(tools)/pdf-merge/page';
import PDFSplitPage from '@/app/(tools)/pdf-split/page';
import { downloadBlob } from '@/lib/files';
import { loadPdf, PasswordNeeded } from '@/lib/pdf-load';
import { imagesToPdf } from '@/tools/pdf-convert/images-to-pdf';
import { mergePdfs, UnreadableFile } from '@/tools/pdf-merge/merge-pdfs';
import { countPages, takePages } from '@/tools/pdf-split/split-pdf';

vi.mock('@/lib/files', async (original) => ({
  ...(await original<typeof import('@/lib/files')>()),
  downloadBlob: vi.fn(),
}));
vi.mock('@/tools/pdf-merge/merge-pdfs', async (original) => ({
  ...(await original<typeof import('@/tools/pdf-merge/merge-pdfs')>()),
  mergePdfs: vi.fn(),
}));
vi.mock('@/tools/pdf-split/split-pdf', async (original) => ({
  ...(await original<typeof import('@/tools/pdf-split/split-pdf')>()),
  countPages: vi.fn(),
  takePages: vi.fn(),
}));
vi.mock('@/tools/pdf-convert/images-to-pdf', () => ({ imagesToPdf: vi.fn() }));
vi.mock('@/lib/pdf-view', async (original) => ({
  ...(await original<typeof import('@/lib/pdf-view')>()),
  openPdf: vi.fn(async () => ({
    pageCount: 2,
    draw: async () => {},
    close: async () => {},
  })),
}));
vi.mock('@/lib/pdf-load', async (original) => ({
  ...(await original<typeof import('@/lib/pdf-load')>()),
  loadPdf: vi.fn(),
}));

const pdf = (name: string) =>
  new File(['x'], name, { type: 'application/pdf' });
const image = (name: string) => new File(['x'], name, { type: 'image/png' });
const blob = new Blob(['x'.repeat(2048)]);
const click = (name: string) =>
  userEvent.click(screen.getByRole('button', { name }));

describe('PDF Merge', () => {
  const list = () =>
    screen.getByRole('list', { name: 'Chosen files, in the order they join' });
  const chosen = () =>
    within(list())
      .getAllByRole('img')
      .map((name) => name.getAttribute('aria-label'));
  const joined = (call = 0) =>
    vi
      .mocked(mergePdfs)
      .mock.calls[call][0].map((item) =>
        item instanceof File ? [item.name] : [item.file.name, item.password],
      );

  async function choose(...names: string[]) {
    render(<PDFMergePage />);
    await userEvent.upload(
      screen.getByLabelText('Choose PDFs'),
      names.map(pdf),
    );
    await screen.findByRole('list', {
      name: 'Chosen files, in the order they join',
    });
  }

  beforeEach(() => vi.mocked(mergePdfs).mockReset());

  it('orders, removes and joins files, then downloads', async () => {
    vi.mocked(mergePdfs).mockResolvedValue({ blob, pages: 2 });
    await choose('a.pdf', 'b.pdf', 'c.pdf');
    expect(await screen.findByText(/6 pages in all/)).toBeInTheDocument();
    await click('Move c.pdf earlier');
    await click('Move a.pdf later');
    expect(chosen()).toEqual(['c.pdf', 'a.pdf', 'b.pdf']);
    await click('Sort by name');
    expect(chosen()).toEqual(['a.pdf', 'b.pdf', 'c.pdf']);
    await click('Remove a.pdf');
    await click('Join into one PDF');

    expect(await screen.findByText(/2 pages, 2 KB/)).toBeInTheDocument();
    expect(joined()).toEqual([
      ['b.pdf', undefined],
      ['c.pdf', undefined],
    ]);
    expect(screen.queryByRole('list', { name: /Chosen files/ })).toBeNull();
    await click('Download merged.pdf');
    expect(downloadBlob).toHaveBeenCalledWith(blob, 'merged.pdf');

    // Back to the files, which are all still there
    await click('Back to your files');
    expect(chosen()).toEqual(['b.pdf', 'c.pdf']);
    await click('Remove b.pdf');
    expect(
      screen.getByRole('button', { name: 'Add one more PDF' }),
    ).toBeDisabled();
  });

  it('asks for the password of a locked file, or leaves it out', async () => {
    vi.mocked(mergePdfs)
      .mockRejectedValueOnce(new UnreadableFile('b.pdf', 1, true))
      .mockResolvedValue({ blob, pages: 2 });
    vi.mocked(loadPdf)
      .mockRejectedValueOnce(new PasswordNeeded(true))
      .mockResolvedValue({} as never);
    await choose('a.pdf', 'b.pdf', 'c.pdf');
    await click('Join into one PDF');

    expect(await screen.findByText('This PDF is locked')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Password/), 'nope{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('does not open');
    await userEvent.clear(screen.getByLabelText(/Password/));
    await userEvent.type(screen.getByLabelText(/Password/), '1234{Enter}');
    expect(await screen.findByText(/is ready/)).toBeInTheDocument();
    expect(joined(1)).toEqual([
      ['a.pdf', undefined],
      ['b.pdf', '1234'],
      ['c.pdf', undefined],
    ]);

    await click('Back to your files');
    vi.mocked(mergePdfs).mockRejectedValueOnce(
      new UnreadableFile('c.pdf', 2, true),
    );
    await click('Join into one PDF');
    await click('Leave this file out');
    expect(await screen.findByText(/is ready/)).toBeInTheDocument();
    expect(joined(3)).toEqual([
      ['a.pdf', undefined],
      ['b.pdf', '1234'],
    ]);
  });

  it('says which file is bad', async () => {
    vi.mocked(mergePdfs).mockRejectedValueOnce(new UnreadableFile('b.pdf'));
    await choose('a.pdf', 'b.pdf');
    await click('Join into one PDF');
    expect(await screen.findByRole('alert')).toHaveTextContent('read b.pdf');

    vi.mocked(mergePdfs).mockRejectedValueOnce(new Error('out of memory'));
    await click('Join into one PDF');
    expect(await screen.findByText(/Try fewer/)).toBeInTheDocument();
  });
});

describe('PDF Split', () => {
  async function choose() {
    render(<PDFSplitPage />);
    await userEvent.upload(screen.getByLabelText('Choose a PDF'), pdf('a.pdf'));
  }

  it('takes pages out and downloads them', async () => {
    vi.mocked(countPages).mockResolvedValue(9);
    vi.mocked(takePages).mockResolvedValue(blob);
    await choose();
    expect(await screen.findByText(/9 pages/)).toBeInTheDocument();

    const pages = screen.getByLabelText(/Pages to keep/);

    await userEvent.type(pages, '10{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('from 1 to 9');
    await userEvent.clear(pages);
    await userEvent.type(pages, '4{Enter}');
    expect(await screen.findByText(/1 page, 2 KB/)).toBeInTheDocument();
    expect(takePages).toHaveBeenCalledWith(expect.any(File), [4], undefined);
    await click('Download a_pages.pdf');
    expect(downloadBlob).toHaveBeenCalledWith(blob, 'a_pages.pdf');

    // Back to the same PDF, to take out other pages
    await click('Back to your files');
    expect(screen.getByLabelText(/Pages to keep/)).toHaveValue('4');
  });

  it('opens a locked PDF with its password', async () => {
    vi.mocked(countPages)
      .mockRejectedValueOnce(new PasswordNeeded())
      .mockResolvedValue(3);
    vi.mocked(takePages).mockResolvedValue(blob);
    await choose();
    await userEvent.type(
      await screen.findByLabelText(/Password/),
      '1234{Enter}',
    );
    expect(await screen.findByText(/3 pages/)).toBeInTheDocument();
    expect(countPages).toHaveBeenLastCalledWith(expect.any(File), '1234');
    expect(screen.queryByText('This PDF is locked')).toBeNull();
    await userEvent.type(screen.getByLabelText(/Pages to keep/), '2{Enter}');
    expect(takePages).toHaveBeenLastCalledWith(expect.any(File), [2], '1234');
  });

  it('can leave a locked PDF for another one', async () => {
    vi.mocked(countPages).mockRejectedValueOnce(new PasswordNeeded());
    await choose();
    await click('Choose another PDF');
    expect(screen.getByLabelText('Choose a PDF')).toBeInTheDocument();
    expect(screen.queryByText('This PDF is locked')).toBeNull();
  });

  it('reports a file it cannot read or split', async () => {
    vi.mocked(countPages).mockRejectedValueOnce(new Error('locked'));
    await choose();
    expect(await screen.findByRole('alert')).toHaveTextContent('read a.pdf');

    vi.mocked(countPages).mockResolvedValue(9);
    vi.mocked(takePages).mockRejectedValueOnce(new Error('out of memory'));
    await userEvent.upload(screen.getByLabelText('Choose a PDF'), pdf('b.pdf'));
    await userEvent.type(
      await screen.findByLabelText(/Pages to keep/),
      '1{Enter}',
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Try fewer');
  });
});

describe('Images to PDF', () => {
  beforeEach(() => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });

  async function make() {
    render(<PDFConvertPage />);
    await userEvent.upload(screen.getByLabelText('Choose images'), [
      image('a.png'),
      image('b.png'),
    ]);
    await screen.findByRole('list', { name: 'Chosen images, in page order' });
    await click('Make a PDF');
  }

  it('orders and removes images', async () => {
    vi.mocked(imagesToPdf).mockResolvedValue({ blob, pages: 1, failed: [] });
    render(<PDFConvertPage />);
    await userEvent.upload(screen.getByLabelText('Choose images'), [
      image('a.png'),
      image('b.png'),
      image('c.png'),
    ]);
    await click('Move c.png earlier');
    await click('Remove a.png');
    await click('Make a PDF');
    expect(
      vi.mocked(imagesToPdf).mock.lastCall![0].map((file) => file.name),
    ).toEqual(['c.png', 'b.png']);
    await click('Back to your files');
    expect(screen.getByText(/2 images/)).toBeInTheDocument();
  });

  it('makes a PDF and lists the images it left out', async () => {
    vi.mocked(imagesToPdf).mockResolvedValue({
      blob,
      pages: 1,
      failed: ['b.png'],
    });
    await make();
    expect(await screen.findByRole('alert')).toHaveTextContent('b.png');
    await click('Download images.pdf');
    expect(downloadBlob).toHaveBeenCalledWith(blob, 'images.pdf');
  });

  it('offers no download when it fails', async () => {
    vi.mocked(imagesToPdf).mockRejectedValue(new Error('out of memory'));
    await make();
    expect(await screen.findByRole('alert')).toHaveTextContent('Try fewer');
    expect(screen.queryByText(/is ready/)).toBeNull();
  });
});
