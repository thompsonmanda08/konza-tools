import { loadPdf, PasswordNeeded } from '@/lib/pdf-load';

/** Names the file that could not be read, so the user knows which to remove. */
export class UnreadableFile extends Error {
  constructor(
    public readonly fileName: string,
    /** Its place in the list, from 0. */
    public readonly index = 0,
    /** It needs a password, or the one given is wrong. */
    public readonly isLocked = false,
  ) {
    super(`Could not read ${fileName}`);
  }
}

/** Joins PDFs in the given order. The new PDF has no password. */
export async function mergePdfs(
  files: (File | { file: File; password?: string })[],
): Promise<{ blob: Blob; pages: number }> {
  const { PDFDocument } = await import('@cantoo/pdf-lib');
  const merged = await PDFDocument.create();

  // One at a time, because phones run out of memory on several large files
  for (const [index, item] of files.entries()) {
    const { file, password } = item instanceof File ? { file: item } : item;

    try {
      const source = await loadPdf(file, password);
      const pages = await merged.copyPages(source, source.getPageIndices());

      pages.forEach((page) => merged.addPage(page));
    } catch (reason) {
      throw new UnreadableFile(
        file.name,
        index,
        reason instanceof PasswordNeeded,
      );
    }
  }

  const bytes = await merged.save();

  return {
    blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
    pages: merged.getPageCount(),
  };
}
