import type { PDFFont } from '@cantoo/pdf-lib';

/** Something the user can put right. Its message is shown as it is. */
export class FormProblem extends Error {}

/** For a part of our own code that did not arrive. */
export const notLoaded = () => {
  throw new FormProblem(
    'Could not load what is needed to save. Check your connection and try again.',
  );
};

/** Drops invisible characters that come with pasted text. Keeps every space. */
export const printable = (text: string) =>
  text
    .normalize('NFC')
    .replace(/\p{Cf}/gu, '')
    .replaceAll('\u2011', '-')
    .replace(/[^\S\n]/g, ' ');

/** The same, and tidies spaces. */
export const clean = (text: string) =>
  printable(text).replace(/ +/g, ' ').trim();

/** Breaks text into lines, and breaks words that are wider than a line. */
export function wrap(
  text: string,
  width: number,
  measure: (text: string) => number,
): string[] {
  return text.split('\n').flatMap((paragraph) => {
    const lines: string[] = [];
    let line = '';

    for (const word of paragraph.split(' ')) {
      const longer = line ? `${line} ${word}` : word;

      if (measure(longer) <= width) {
        line = longer;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const character of word) {
        if (line && measure(line + character) > width) {
          lines.push(line);
          line = '';
        }
        line += character;
      }
    }

    return [...lines, line];
  });
}

/**
 * Stops when the font lacks a character. The built-in fonts keep the file small
 * but only know Western letters.
 */
export function checkCharacters(font: PDFFont, texts: string[]): void {
  const known = new Set(font.getCharacterSet());
  const unknown = new Set(
    [...clean(texts.join('\n'))].filter(
      (character) =>
        character !== '\n' && !known.has(character.codePointAt(0)!),
    ),
  );

  if (unknown.size > 0) {
    throw new FormProblem(
      `The PDF cannot show these characters: ${[...unknown].join(' ')} Take them out and try again.`,
    );
  }
}
