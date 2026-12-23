import type { PDFDocument, PDFFont } from '@cantoo/pdf-lib';

import { FormProblem } from '@/lib/pdf-text';

// Liberation Sans, SIL Open Font License 1.1. The fonts built into PDF readers
// lack letters such as ŋ and ŵ
const url = new URL(
  'pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf',
  import.meta.url,
);

/** The name of the font on the page, so that text looks as it will be saved. */
export const FONT_NAME = 'Konza PDF';

let loading: Promise<ArrayBuffer> | null = null;

/** Fetches the font once, and gives it to the page too. */
export function loadFont(): Promise<ArrayBuffer> {
  loading ??= (async () => {
    try {
      const response = await fetch(url.href);

      if (!response.ok) throw new Error(`Font: ${response.status}`);
      const data = await response.arrayBuffer();

      document.fonts?.add(new FontFace(FONT_NAME, data));

      return data;
    } catch {
      loading = null; // so that the next try fetches it again
      throw new FormProblem(
        'Could not load the letters for your text. Check your connection and try again.',
      );
    }
  })();

  return loading;
}

/** Puts the letters that are used into the PDF. */
export async function embedFont(pdf: PDFDocument): Promise<PDFFont> {
  const [{ default: fontkit }, data] = await Promise.all([
    import('@cantoo/fontkit'),
    loadFont(),
  ]);

  pdf.registerFontkit(fontkit);

  return pdf.embedFont(data, { subset: true });
}
