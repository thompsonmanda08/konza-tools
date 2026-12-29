import type { PDFDocument } from '@cantoo/pdf-lib';

/** The file is locked, and the password is missing or wrong. */
export class PasswordNeeded extends Error {
  constructor(public readonly isWrong = false) {
    super(isWrong ? 'Wrong password' : 'Password needed');
  }
}

/**
 * Opens a PDF with pdf-lib. A file locked with an open password needs it; one
 * that only limits changes opens without.
 */
export async function loadPdf(
  file: Blob,
  password?: string,
): Promise<PDFDocument> {
  const { EncryptedPDFError, PDFDocument } = await import('@cantoo/pdf-lib');
  const bytes = await file.arrayBuffer();

  try {
    return await PDFDocument.load(bytes);
  } catch (reason) {
    if (!(reason instanceof EncryptedPDFError)) throw reason;
  }
  try {
    return await PDFDocument.load(bytes, { password: password ?? '' });
  } catch (reason) {
    if (reason instanceof Error && /password/i.test(reason.message)) {
      throw new PasswordNeeded(password !== undefined);
    }
    throw reason;
  }
}

/** Locks a new PDF with the password its source had, with nothing forbidden. */
export function lockLikeSource(pdf: PDFDocument, password?: string) {
  if (!password) return;
  pdf.encrypt({
    userPassword: password,
    ownerPassword: password,
    permissions: {
      printing: 'highResolution',
      modifying: true,
      copying: true,
      annotating: true,
      fillingForms: true,
      contentAccessibility: true,
      documentAssembly: true,
    },
  });
}
