# PDF toolbox and rich text (part 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** One toolbox that fits the selected item, typing on the page, Redo, a color for each item,
and bold, italic, underline, size, alignment and a serif font for added text.

**Architecture:** Each mark carries its own look, and `saveChanges` writes it. `PageMarker` shows
only the page and its marks. A new sticky bar holds the page number, Undo, Redo and the tools.
History moves to a small hook.

**Tech Stack:** What is there: React, Tailwind, `@cantoo/pdf-lib`, `pdfjs-dist`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-30-pdf-edit-words-design.md`. This plan is part 1 of its
"Release" only: the sections "Added text" and "The toolbox".

## Global Constraints

- No new package. No change to how existing words in a PDF are treated; that is part 2. Do not show
  "Tap any words to change them", and do not change the answer in `guides.ts` about existing words.
- Check every screen at 360px first. Every button in the bar is at least 44px high and wide.
- Bar tools take at most two rows at 360px. The row with the page number is hidden while typing.
- Text size 6 to 48 points, in steps of 1. Text colors: black, blue, red, green. Signatures and
  ticks: black and blue. Pictures have no color.
- A font is loaded only when it is used. PDF Sign loads nothing more than now at the start.
- Color is always said in words too. Page wording is simple English, American spelling.
- Coverage stays at 85% or more. Never run the whole test suite or end-to-end tests without the
  user's approval, asked for each time. Run the named files only.
- Other people work in the main checkout. Work in a separate worktree, on `feat/pdf-toolbox`. Do not
  touch or commit files outside this plan.
- Commits, pull requests and files never mention an AI tool. Do not push without being asked.

## Review Focus

- **Pressing Bold while typing:** the phone's keyboard must not close and no letters may be lost
  (Task 4).
- **Serif text with ŋ or ŵ:** Times lacks them. The screen and the file must both use Liberation
  Sans (Tasks 1 and 3).
- **No connection when Bold is first pressed:** the work stays, saving says why it failed, and a
  later save works (Task 1).
- **Turned and cropped pages:** centered and underlined text must land where the screen showed it
  (Task 1).
- **Text that grows past the edge of the page while typing:** it must not be cut off in the saved
  file (Task 3).

## Files

| File, under `frontend/web/src/`             | Job                                                  |
| ------------------------------------------- | ---------------------------------------------------- |
| `lib/pdf-font.ts` (change)                  | Fonts by look, for the PDF and for the screen        |
| `lib/pdf-marks.ts` (change)                 | The look and color of a mark, and writing them       |
| `components/pdf/use-history.ts` (new)       | Undo and Redo                                        |
| `components/pdf/page-marker.tsx` (change)   | The page, its marks, typing on it, the corner handle |
| `components/pdf/text-on-page.tsx` (new)     | One added text: shown, or being typed                |
| `components/pdf/page-nav.tsx` (new)         | Page number, zoom, Undo, Redo                        |
| `components/pdf/toolbox.tsx` (new)          | The tools for what is selected                       |
| `components/pdf/pdf-workspace.tsx` (change) | Joins them                                           |

---

### Task 1: Write the look of each mark into the PDF

**Files:**

- Modify: `frontend/web/src/lib/pdf-font.ts`, `frontend/web/src/lib/pdf-marks.ts`
- Modify, only so that it still works: `components/pdf/page-marker.tsx`,
  `components/pdf/pdf-workspace.tsx`
- Test: `src/__tests__/lib/pdf-marks.test.ts`, `src/__tests__/lib/pdf-font.test.ts` (new); drop
  `ink` from `pdf-fields.test.ts`, `pdf-flatten.test.ts` and
  `src/__tests__/tools/pdf-workspace.test.tsx`. Also
  `src/__tests__/components/page-marker.test.tsx`, for the color of a mark

**Interfaces produced:**

```ts
// pdf-font.ts
export type Face = { serif: boolean; bold: boolean; italic: boolean };
export const plain: Face; // all false
/** Times only knows Western letters. Without them all, the text is not serif. */
export function faceFor(text: string, face: Face): Face;
/** Fetches one of the four Liberation Sans files once, and gives it to the page. */
export function loadFont(face?: Face): Promise<ArrayBuffer>;
export function embedFont(pdf: PDFDocument, face?: Face): Promise<PDFFont>;
/** `fontFamily`, `fontWeight` and `fontStyle` for the screen. */
export function fontStyle(face: Face): CSSProperties;

// pdf-marks.ts
export type Color = readonly [number, number, number]; // 0 to 1
export const inks: Record<'black' | 'blue' | 'red' | 'green', Color>;
export type Align = 'left' | 'center' | 'right';
export type ShapeMark = Place & { kind: 'shape'; shape: Shape; scale: number; color: Color };
export type TextMark = Place &
  Face & {
    kind: 'text';
    text: string;
    size: number;
    spacing: number;
    underline: boolean;
    align: Align;
    color: Color;
  };
// Changes no longer has `ink`
```

`Color` is a free value, not a name, because part 3 has to keep any color of an existing line.
`black` and `blue` keep their values. Red is `[0.75, 0.1, 0.1]`, green is `[0.05, 0.4, 0.15]`.

- [ ] **Step 1:** Make the worktree with superpowers:using-git-worktrees, branch `feat/pdf-toolbox`
      from `main`. Copy this plan and its spec into it if they are not in Git yet, and commit them:
      `docs(pdf): design and plan the new toolbox`. Install packages.
- [ ] **Step 2:** Write failing tests in `pdf-font.test.ts`, with `fetch` stubbed as in
      `pdf-marks.test.ts`:
  - `faceFor('Plot 5 é €', serif)` stays serif. `faceFor('ŋ', serif)` and `faceFor('ŵ', serif)` give
    `serif: false` and keep `bold` and `italic`.
  - `loadFont({ ...plain, bold: true })` twice fetches `LiberationSans-Bold.ttf` once. The other two
    looks fetch `LiberationSans-Italic.ttf` and `LiberationSans-BoldItalic.ttf`.
  - After one failed fetch, `loadFont` rejects with a `FormProblem`; the next call fetches again and
    works.
  - `embedFont(pdf, serif)` fetches nothing.
- [ ] **Step 3:** Write failing tests in `pdf-marks.test.ts`. Give its `text` helper the new fields:
      `...plain, underline: false, align: 'left', color: inks.black`.
  - Two texts, one red and bold, one blue: `inside(saved)` has both `rg` colors, and the page has
    two fonts, one with `Bold` in its name.
  - Serif bold italic writes with `Times-BoldItalic`. Serif with `'ŋ'` writes with Liberation Sans,
    and `read()` gives back `ŋ`.
  - `'Lusaka\nPlot 12345'` at size 20 with `align: 'right'`: the right ends of both lines, from
    `read()` plus the item's `width`, differ by less than 0.5. With `'center'`, so do their middles.
    With `spacing: 4` too, within 4.
  - An underline is a filled rectangle as wide as its line, 0.05 of the size high, its top 0.075 of
    the size below the baseline. Add the underlined, centered case to the existing table of turns 0,
    90, 180 and 270 on cropped pages.
  - A tick with `color: inks.blue` is blue next to a black one.
  - A bold text whose font cannot be fetched rejects with the `FormProblem` about the connection.
- [ ] **Step 4:** Run
      `pnpm vitest run src/__tests__/lib/pdf-font.test.ts src/__tests__/lib/pdf-marks.test.ts`.
      Expected: FAIL, on the missing exports.
- [ ] **Step 5:** Implement. Serif uses pdf-lib's built-in `TimesRoman`, `TimesRomanBold`,
      `TimesRomanItalic` and `TimesRomanBoldItalic`. Embed each font once for each save.
      `checkCharacters` runs for each font with its own texts. Form values and `prepareFields` keep
      the plain font. Write each line of a text by itself, because lines can start at different
      places; `at` gets a second offset along the line. A line is as wide as `widthOfTextAtSize`
      plus `spacing` for each letter, the last one too, as on the screen. `fontStyle` gives
      `"Times New Roman", Times, serif` for serif, and `FONT_NAME` for the rest, with one `FontFace`
      for each weight and slant.
- [ ] **Step 6:** Keep the screen working: `PageMarker` takes the color from the mark, and the ink
      button recolors all marks and the next ones. It goes away in Task 4.
- [ ] **Step 7:** Run the two files again, plus `pdf-fields.test.ts`, `pdf-flatten.test.ts` and
      `src/__tests__/tools/pdf-workspace.test.tsx`, and `pnpm type-check`. Expected: PASS.
- [ ] **Step 8:** Commit: `feat(pdf): give each mark its own color and text its own look`.

### Task 2: Undo and Redo

**Files:**

- Create: `frontend/web/src/components/pdf/use-history.ts`
- Modify: `frontend/web/src/components/pdf/pdf-workspace.tsx`
- Test: `src/__tests__/components/use-history.test.ts` (new)

**Interfaces produced:**

```ts
export function useHistory<T>(start: T): {
  value: T;
  /** Changes with the same `step` in a row are taken back together. */
  change(next: T, step?: string): void;
  /** Gives the value that is current afterwards. */
  undo(): T;
  redo(): T;
  /** Goes back to before the last step, and leaves nothing to redo. */
  drop(): void;
  canUndo: boolean;
  canRedo: boolean;
};
```

- [ ] **Step 1:** Write failing tests with `renderHook`:
  - three changes, two undos, one redo gives the second value;
  - a change after an undo makes `canRedo` false;
  - two changes with step `'a'` are one undo; `'a'`, undo, `'a'` are two steps;
  - `drop` gives the value before the last step, and `canRedo` is false;
  - `undo` with nothing to undo changes nothing.
- [ ] **Step 2:** Run `pnpm vitest run src/__tests__/components/use-history.test.ts`. Expected:
      FAIL.
- [ ] **Step 3:** Implement it, and use it in `Pages` in place of `changes`, `past` and `lastStep`.
      After Undo or Redo, show the page where something changed: a page that came back, or else the
      page of the first mark that differs.
- [ ] **Step 4:** Run it again with `src/__tests__/tools/pdf-workspace.test.tsx`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(pdf): bring back what was undone`.

### Task 3: Type and resize on the page

**Files:**

- Create: `frontend/web/src/components/pdf/text-on-page.tsx`
- Modify: `frontend/web/src/components/pdf/page-marker.tsx`, `pdf-workspace.tsx`
- Modify: `frontend/web/src/app/(tools)/pdf-edit/page.tsx`, `pdf-sign/page.tsx`
- Test: `src/__tests__/tools/pdf-workspace.test.tsx`,
  `src/__tests__/components/page-marker.test.tsx` (its older tests follow the new props and
  controls; keep what they check)

**Interfaces:**

- Consumes: `faceFor`, `fontStyle`, `useHistory().drop`.
- Produces, on `PageMarker`: `zoom: number`, `onZoom(zoom: number)`, `typing: boolean` (the selected
  text is being typed) and `onTyping(typing: boolean)`. `Pages` holds both values. Also
  `resized(mark: Mark, by: number, page: Size): Mark` from `page-marker.tsx`, for Task 4.

**How it behaves:**

- Add text puts a text on the page and starts typing in it at once. A tap on another text selects
  it; a tap on a selected text, or Enter, starts typing. Dragging moves it and never starts typing.
- The typing box is a `<textarea aria-label="Text">` that lies exactly over the shown text, with the
  same font, size, spacing, alignment and color. It grows with the text: the shown text stays in the
  layout, hidden, and gives the size.
- Escape, a tap elsewhere, or Done ends typing. A new text that is still empty goes away with
  `drop()`. An older text that was emptied is removed as a normal change.
- When typing ends, the text moves left or up as far as needed to be on the page.
- If letters are under 16px on the screen, typing sets `zoom` to the smallest of 1, 1.5, 2, 3, 4
  that makes them 16px, or 4. The same rule replaces the fixed double zoom for form fields. The zoom
  button goes to 1 if the page is zoomed, or else to 2.
- A selected mark has a round handle at its bottom right corner. Dragging it resizes from the top
  left corner. It is `aria-hidden`, because the buttons of Task 4 do the same. Its touch area is
  44px. One drag is one step for Undo.
- The size slider goes away. Remove stays until Task 4.

- [ ] **Step 1:** Write failing tests:
  - Add text, type `Plot 5{Enter}Lusaka`, press Escape: the saved mark has `text: 'Plot 5\nLusaka'`,
    and no dialog was opened.
  - Add text, then Escape at once: no text is left, and Undo is disabled.
  - Click a text once: no textbox. Click it again: a textbox with the text, focused. Clear it and
    press Escape: the text is gone; Undo brings it back with its words.
  - With a view 600 wide and a page 2400 points wide, a 12-point text is 3px high at zoom 1. Typing
    in it makes `draw` be called with width 2400, which is zoom 4.
  - Drag the handle of a tick (`data-testid="resize"`) by 14px to the right at scale 1: `scale` goes
    from 1 to 2. One Undo makes it 1 again.
  - A text at the right edge that grows wider than the room left has, after typing, a `left` at
    which `left + width` is at most the page's width. Mock `offsetWidth`.
  - A serif text with `ŋ` is shown with `Konza PDF` as its font.
- [ ] **Step 2:** Run
      `pnpm vitest run src/__tests__/tools/pdf-workspace.test.tsx src/__tests__/components/page-marker.test.tsx`.
      Expected: FAIL.
- [ ] **Step 3:** Implement. Remove the "Your text" dialog and "Change text". Keep the shift that
      puts the shown baseline where the PDF has it: `0.054em` for Liberation Sans, `0.0625em` for
      Times. On screen, underline with `text-decoration-thickness: 0.05em` and
      `text-underline-offset: 0.075em`. Fetch the font of a look as soon as it is used, and ignore a
      failure there: saving reports it.
- [ ] **Step 4:** Read the guide on `viewport` in `node_modules/next/dist/docs/`, then export
      `viewport` with `interactiveWidget: 'resizes-content'` from both pages, so that the bar stays
      above the keyboard on Android. iPhones ignore it; the page still scrolls the text into view.
- [ ] **Step 5:** Run the test again, and `pnpm type-check`. Expected: PASS.
- [ ] **Step 6:** Commit: `feat(pdf): type and resize on the page itself`.

### Task 4: The toolbox

**Files:**

- Create: `frontend/web/src/components/pdf/page-nav.tsx`,
  `frontend/web/src/components/pdf/toolbox.tsx`
- Modify: `frontend/web/src/components/pdf/pdf-workspace.tsx`, `page-marker.tsx`
- Test: `src/__tests__/tools/pdf-workspace.test.tsx`,
  `src/__tests__/components/page-marker.test.tsx` (its older tests follow the new props and
  controls; keep what they check)

**What the bar shows:**

| Selected          | Buttons, by accessible name                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------ |
| Nothing           | Add text, Sign, Add tick, Add today's date, Turn or delete this page. PDF Sign: Sign, Add today's date |
| Text              | Row 1: Bold, Italic, Underline, Smaller, Larger, Color. Row 2: Type, Align, More, Delete, Done         |
| Signature or tick | Smaller, Larger, Color, Put on every page, Delete, Done                                                |
| Picture           | The same without Color                                                                                 |

- The page row and the tools share one sticky card. The page row has: previous, page number, next,
  zoom, Undo, Redo. It is hidden while typing. The card must stay sticky while typing, also where
  the keyboard leaves less than the 30rem that it asks for now.
- "Type" is not in the spec's drawing. It is there so that nobody has to guess that a second tap
  starts typing.
- Bold, Italic and Underline have `aria-pressed`. A press while typing keeps the focus and the
  keyboard in the text.
- Smaller and Larger change text by 1 point between 6 and 48, and other marks by a tenth, between 10
  points and the page's width. Presses in a row are one step for Undo.
- Color is named after the color now, such as "Color: black". It swaps the second row for the
  choices, as radio buttons with a swatch and the color's name, until one is chosen. Escape closes
  it.
- Align goes from left to center to right with each press. Its name says the current one, such as
  "Align: left". It is disabled for one line of text.
- More opens a dialog with Font (radio buttons "Plain" and "Serif"), the slider "Space between
  letters", and "Put on every page" if there is more than one page. When a serif text has letters
  that Times lacks, a note there says: "Serif does not have all these letters, so this text stays
  plain."
- A new text or date takes the look used last on this file, without its letter spacing. Signatures
  and ticks take the color used last for a signature or tick. Until then: black, 12 points, plain,
  left.
- Delete and Done clear the selection.

- [ ] **Step 1:** Write failing tests:
  - Select a text and press Bold, Underline, Larger twice, Color, Red: the saved mark has
    `bold: true, underline: true, size: 14, color: inks.red`.
  - While typing `Plo`, press Bold, then type `t`: the textbox still has the focus and the text is
    `Plot`.
  - Add another text: it has that look, with `spacing: 0`. Add a tick after the red text: it is
    black.
  - Text at 48: Larger is disabled. At 6: Smaller is disabled.
  - Align is disabled for `Plot 5`. For two lines, two presses save `align: 'right'`.
  - More, then Serif: the saved mark has `serif: true`. With `ŋ` in the text the note is shown.
  - A picture has no Color button. A signature offers only Black and Blue.
  - Undo then Redo brings a tick back; a new change disables Redo.
  - While typing there is no Next page button; after Done there is.
  - PDF Sign with nothing selected has no Add text, Add tick or Turn or delete this page.
- [ ] **Step 2:** Change the older tests that use "Black ink", "Change text", "Remove" or the size
      slider to the new buttons. Do not drop what they check.
- [ ] **Step 3:** Run
      `pnpm vitest run src/__tests__/tools/pdf-workspace.test.tsx src/__tests__/components/page-marker.test.tsx`.
      Expected: FAIL.
- [ ] **Step 4:** Implement. Move the page row out of `PageMarker`. Delete the ink button, the old
      `Tool` grid and what else is no longer used. Set the marks' scroll margin to the bar's new
      height.
- [ ] **Step 5:** Run the test again, then `pnpm lint` and `pnpm type-check`. Expected: PASS.
- [ ] **Step 6:** Commit: `feat(pdf): show the tools that fit what is selected`.

### Task 5: Words on the site, and a check on the screen

**Files:**

- Modify: `frontend/web/src/tools/guides.ts`, `frontend/web/src/tools/registry.ts`, `docs/TOOLS.md`,
  `docs/brand/design-system/README.md`

- [ ] **Step 1:** In `guides.ts`, say where "Space between letters" now is: select the text, More.
      Name bold, color and size in the steps of PDF Editor. In `registry.ts` add the keywords `bold`
      and `sign`, if the list does not have them. In `docs/TOOLS.md` add the new text options to the
      PDF Editor note. In the design system, replace the example of size as a slider if it no longer
      holds, and say that typing happens on the page. Leave the sentences about existing words.
- [ ] **Step 2:** Run `pnpm atlas`, then `pnpm atlas --check`. Expected: PASS. The four inks are ink
      on paper, not colors of our screens, so they get no row in `tokens.json`.
- [ ] **Step 3:** Run `pnpm build`, start it, and open both tools in Chrome at 360 by 640 with
      touch. Look at a screenshot of each state: nothing selected, text, typing, color, signature,
      picture. Expected: at most two rows of tools, nothing cut off, no sideways scrolling of the
      page around it, every button at least 44 by 44, no console errors.
- [ ] **Step 4:** In the same browser, save one PDF with a text for each of: bold, italic, bold
      italic, serif, underlined, red, centered on two lines; on a normal page and on one turned
      by 90. Compare the saved page with the screen. Expected: each text starts within 1 point of
      where it was shown. Serif text on Android may look a little wider while typing, because
      Android has no Times; "See the new PDF" shows the real one. Write that limit in
      `docs/TOOLS.md`.
- [ ] **Step 5:** Run all PDF test files once more by name, and `pnpm lint` and `pnpm type-check`.
      Expected: PASS.
- [ ] **Step 6:** Commit: `docs(pdf): describe the new toolbox and text options`.
- [ ] **Step 7:** Ask the user for approval to run the full suite with coverage. Then one review of
      the whole branch by a fresh reviewer, with the Review Focus above.

## Not in this plan

- Changing or restyling existing words: parts 2 and 3. Part 2 waits for the owner's five real PDFs
  and the legal answer.
- A check on a real phone. The owner has to do it; the keyboard and the handle need it most.
