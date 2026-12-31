import type { PDFDocument, PDFFont } from '@cantoo/pdf-lib';
import type { CSSProperties } from 'react';

import { FormProblem, notLoaded, printable } from '@/lib/pdf-text';

export type Face = { serif: boolean; bold: boolean; italic: boolean };

export const plain: Face = { serif: false, bold: false, italic: false };

// Liberation Sans, SIL Open Font License 1.1. The fonts built into PDF readers
// lack letters such as ŋ and ŵ. The bundler needs each address in full
const urls = {
  Regular: new URL(
    'pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf',
    import.meta.url,
  ),
  Bold: new URL(
    'pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf',
    import.meta.url,
  ),
  Italic: new URL(
    'pdfjs-dist/standard_fonts/LiberationSans-Italic.ttf',
    import.meta.url,
  ),
  BoldItalic: new URL(
    'pdfjs-dist/standard_fonts/LiberationSans-BoldItalic.ttf',
    import.meta.url,
  ),
};

/** The name of the font on the page, so that text looks as it will be saved. */
export const FONT_NAME = 'Konza PDF';

const styleOf = ({ bold, italic }: Face) =>
  bold ? (italic ? 'BoldItalic' : 'Bold') : italic ? 'Italic' : 'Regular';

/** Everything that the Times built into PDF readers can write. */
const western = /^[\n -~\u00a1-\u00ff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/;

/** Times only knows Western letters. Without them all, the text is not serif. */
export const faceFor = (text: string, { serif, bold, italic }: Face): Face => ({
  serif: serif && western.test(printable(text)),
  bold,
  italic,
});

const loading = new Map<string, Promise<ArrayBuffer>>();

/** Fetches a font file once, and gives it to the page too. Not for serif. */
export function loadFont(face = plain): Promise<ArrayBuffer> {
  const style = styleOf(face);
  const load = async () => {
    try {
      const response = await fetch(urls[style].href);

      if (!response.ok) throw new Error(`Font: ${response.status}`);
      const data = await response.arrayBuffer();

      document.fonts?.add(
        new FontFace(FONT_NAME, data, {
          weight: face.bold ? '700' : '400',
          style: face.italic ? 'italic' : 'normal',
        }),
      );

      return data;
    } catch {
      loading.delete(style); // so that the next try fetches it again
      throw new FormProblem(
        'Could not load the letters for your text. Check your connection and try again.',
      );
    }
  };

  if (!loading.has(style)) loading.set(style, load());

  return loading.get(style)!;
}

/** Puts the letters that are used into the PDF. */
export async function embedFont(
  pdf: PDFDocument,
  face = plain,
): Promise<PDFFont> {
  if (face.serif) {
    const { StandardFonts } = await import('@cantoo/pdf-lib');

    return pdf.embedFont(
      {
        Regular: StandardFonts.TimesRoman,
        Bold: StandardFonts.TimesRomanBold,
        Italic: StandardFonts.TimesRomanItalic,
        BoldItalic: StandardFonts.TimesRomanBoldItalic,
      }[styleOf(face)],
    );
  }
  const [{ default: fontkit }, data] = await Promise.all([
    import('@cantoo/fontkit').catch(notLoaded),
    loadFont(face),
  ]);

  pdf.registerFontkit(fontkit);

  return pdf.embedFont(data, { subset: true });
}

/** The same look on the screen. */
export const fontStyle = ({ serif, bold, italic }: Face): CSSProperties => ({
  fontFamily: serif
    ? '"Times New Roman", Times, serif'
    : `"${FONT_NAME}", Arial, sans-serif`,
  fontWeight: bold ? 700 : 400,
  fontStyle: italic ? 'italic' : 'normal',
  // The PDF does not move letters closer together
  fontKerning: 'none',
});
