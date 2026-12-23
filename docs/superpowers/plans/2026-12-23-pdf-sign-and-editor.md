# PDF Sign and PDF Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two browser-only tools, sign a PDF and fill in a PDF, that beat Adobe's phone app at
getting a form filled in, signed and sent back.

**Architecture:** pdf.js draws one page to a canvas. Marks lie over it as HTML buttons, measured in
points. The form's own fields become inputs. pdf-lib writes it all into the file. Both tools are one
workspace with different buttons.

**Tech Stack:** Next.js 16, React 19, `pdfjs-dist` 6.5.438 (legacy build), `@cantoo/pdf-lib`,
`@cantoo/fontkit` 2.0.12, `perfect-freehand` 1.2.3, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-23-pdf-sign-and-editor-design.md`

## Global Constraints

- Follow `AGENTS.md`, `docs/development/00-conventions.md` and the design system. 360px first, tap
  targets of 44px or more, typed text of 16px or more, no new colors.
- Files and signatures stay in memory. Nothing goes to `localStorage` or a server.
- Load pdf.js, pdf-lib and perfect-freehand with `import()` after a file is chosen. Load fontkit and
  the font only when text is added or a field is filled.
- Pin the three new packages to the exact versions above.
- Never call `removePage`: the deleted text stays in the file. Never save a locked file in place:
  some readers cannot open it again.
- A tool stays `building` in `registry.ts` until its task has passed the browser check.
- Run single test files only. The full suite, coverage and end-to-end runs need the user's approval.
- Commit messages: `feat(scope): ...`, with no AI attribution. Work on a new branch,
  `feat/pdf-sign-edit`.

## Review Focus

1. **Letters the font lacks** must be refused by name, never saved as `?`. Tests in tasks 2 and 3.
2. **A crop box larger than the paper.** pdf.js shows only the overlap; marks must use the same
   overlap. Test in task 2.
3. **Changing page or file while a page is still drawing** must never show the wrong page. Test in
   task 1.
4. **Radio buttons whose shown names differ from their stored values** must select the one the user
   tapped. Test in task 3.
5. **A tap on the signature pad with no movement** must not make a broken signature. Test in task 4.

---

### Task 1: Show a PDF page

**Files:**

- Create: `frontend/web/src/lib/pdf-view.ts`, `frontend/web/scripts/copy-pdfjs.mjs`
- Modify: `frontend/web/package.json`, `turbo.json`, `.gitignore`, `pnpm-lock.yaml`
- Test: `frontend/web/src/__tests__/lib/pdf-view.test.ts`

**Interfaces:**

- Consumes: `FormProblem` from `src/lib/pdf-text.ts`.
- Produces:

```ts
export type Size = { width: number; height: number }; // points, as shown
export type PdfView = {
  pageCount: number;
  isSigned: boolean;
  /** Its author allows adding marks and filling in fields. */
  canMark: boolean;
  /** Its author allows turning and deleting pages. */
  canChangePages: boolean;
  /** `turn` is 0, 90, 180 or 270, added to the page's own turn. */
  size(page: number, turn: number): Promise<Size>;
  /** Draws page (from 1) `width` CSS pixels wide. A new call cancels the last.
   *  Without `fields` the form's own fields are left out, for inputs to cover. */
  draw(
    canvas: HTMLCanvasElement,
    page: number,
    turn: number,
    width: number,
    fields: boolean,
  ): Promise<void>;
  close(): Promise<void>;
};
/** Needs a password, or got a wrong one. */
export class PasswordNeeded extends Error {}
export async function openPdf(file: Blob, password?: string): Promise<PdfView>;
```

- [ ] **Step 1:** Create the branch. Add the three packages to `frontend/web`.
- [ ] **Step 2:** Write `copy-pdfjs.mjs`. It empties `public/pdfjs`, then copies `cmaps`,
      `standard_fonts`, `iccs` and `wasm` from `pdfjs-dist` to `public/pdfjs/<version>/`, with their
      licenses. Run it from `predev` and `prebuild`. Ignore the folder in Git. Add `public/pdfjs/**`
      to the `build` outputs in `turbo.json`; without it, a cached build has no fonts. The phone
      fetches these files only when a PDF needs them.
- [ ] **Step 3:** Write failing tests with `pdfjs-dist/legacy/build/pdf.mjs` mocked:
  - `size` gives 300 by 500 for `view` `[20, 30, 320, 530]`, and 500 by 300 with a turn of 90. Use
    `page.view`, not the viewport, which also counts `UserUnit`.
  - A second `draw` calls `cancel()` on the first render task, and the first promise resolves
    without an error.
  - With `devicePixelRatio` 4 and width 2000, `canvas.width * canvas.height` is at most 16,000,000.
  - `close` calls `destroy()` on the loading task.
  - A `PasswordException` rejects with `PasswordNeeded`.
  - With no permission list, both permissions are true. With `[FILL_INTERACTIVE_FORMS]` or
    `[MODIFY_ANNOTATIONS]` only `canMark` is true. With `[]` both are false. `MODIFY_CONTENTS` gives
    both; `ASSEMBLE` gives `canChangePages`.
  - An XFA form without normal fields rejects with a `FormProblem`: "This form was made for Adobe's
    desktop program and cannot be filled in here."
  - If the library cannot load, `openPdf` rejects with a `FormProblem`: "Could not load the page
    viewer. Check your connection, or update your browser and try again."
- [ ] **Step 4:** Run `pnpm vitest run src/__tests__/lib/pdf-view.test.ts`. Expected: FAIL.
- [ ] **Step 5:** Implement `openPdf`. Set `workerSrc` from
      `new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url)`, as `read-text.ts`
      does. Pass `cMapUrl`, `standardFontDataUrl`, `iccUrl` and `wasmUrl` under
      `/pdfjs/${version}/`. Use `AnnotationMode.ENABLE`, or `ENABLE_FORMS` when `fields` is false.
- [ ] **Step 6:** Run the test again. Expected: PASS.
- [ ] **Step 7: Gate.** Run `pnpm build` and `pnpm start`. From a temporary page, draw a text PDF, a
      JBIG2 scan and a JPEG 2000 scan in Chrome. Expected: all show, everything loads from our
      server, no console errors. If the worker does not load, copy it to `public/pdfjs/<version>/`
      and point `workerSrc` there. Then measure the first page of a 1 MB scan with the processor
      slowed 6 times: under 4 seconds passes. If it fails, stop and tell the user; PDFium is the
      fallback. Delete the temporary page.
- [ ] **Step 8:** Commit: `feat(pdf): show a PDF page in the browser`.

### Task 2: Write marks into the PDF

**Files:**

- Create: `frontend/web/src/lib/pdf-marks.ts`, `frontend/web/src/lib/pdf-font.ts`
- Test: `frontend/web/src/__tests__/lib/pdf-marks.test.ts`

**Interfaces:**

- Consumes: `checkCharacters`, `clean` and `FormProblem` from `src/lib/pdf-text.ts`.
- Produces:

```ts
type Place = { id: number; page: number; left: number; top: number }; // points, as shown
/** A filled SVG path, drawn in a box of width by height, at `scale`. */
export type Shape = { path: string; width: number; height: number };
export type ShapeMark = Place & { kind: 'shape'; shape: Shape; scale: number };
/** A PNG. White parts let the page show through. */
export type PictureMark = Place & {
  kind: 'picture';
  picture: Blob;
  width: number;
  height: number;
};
/** Lines are 1.2 × size apart. The first baseline is `size` below `top`. */
export type TextMark = Place & {
  kind: 'text';
  text: string;
  size: number;
  spacing: number; // extra points between letters, for forms with one box each
};
export type Mark = ShapeMark | PictureMark | TextMark;
export type Ink = 'black' | 'blue';
export type Changes = {
  marks: Mark[];
  ink: Ink;
  /** Field name to its new value. */
  values: Record<string, string | boolean>;
  turns: Record<number, number>;
  removed: number[];
};
export const tick: Shape;
export async function saveChanges(
  file: Blob,
  changes: Changes,
  password?: string,
): Promise<{ blob: Blob; pages: number; isFlattened: boolean }>;

// pdf-font.ts
/** The font file, fetched once. Also registers it with the page as "Konza PDF". */
export async function loadFont(): Promise<ArrayBuffer>;
```

Pages count from 1 and always mean the original file's pages. `values` is written in task 3.

- [ ] **Step 1:** Write failing tests. Read positions back by opening the result with pdf.js in Node
      and `getTextContent()`, converted with the viewport. Stub `fetch` to give the font from
      `node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf`.
  - Text at left 100, top 130, size 20 has its baseline at (100, 150), within 0.5, on a page of 400
    by 600 with crop box (20, 30, 300, 500), for page turns of 0, 90, 180 and 270.
  - The same with a crop box of (-50, -50, 600, 800), larger than the paper.
  - The same with `turns: { 1: 90 }` on a page that is not turned.
  - Two lines of text are 1.2 × size apart. `Ng'andu ŋ ŵ` comes back unchanged.
  - Text `Chanda 你` rejects with a `FormProblem` that names `你`.
  - A mark away from every field leaves the form's fields in place, `isFlattened: false`. A mark on
    a field gives no fields and `isFlattened: true`.
  - `removed: [2]` on three pages gives two pages, and a mark on page 3 is on the new page 2. The
    text of page 2 is in none of the result's decoded streams.
  - Removing every page rejects with a `FormProblem`.
  - A file locked with `1234` opens again with `1234` after saving, and not without it.
- [ ] **Step 2:** Run `pnpm vitest run src/__tests__/lib/pdf-marks.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Load with `password ?? ''`. Order: check characters, flatten if needed,
      set turns, draw marks, then, if pages are removed or the file was locked, copy the kept pages
      to a new document with `copyPages` and lock it with the same password. A file locked with only
      an owner password is saved without a lock. Draw shapes with
      `drawSvgPath(path, { x, y, scale, rotate: degrees(turn), color, borderWidth: 0 })`, text with
      `drawText` and `characterSpacing`, pictures with `BlendMode.Multiply`. This position rule was
      tested with real rendering; `box` is the crop box cut to the media box, `turn` is the page's
      own turn plus the user's, 0 to 270:

```ts
const place = {
  0: [box.x + left, box.y + box.height - top],
  90: [box.x + top, box.y + left],
  180: [box.x + box.width - left, box.y + top],
  270: [box.x + box.width - top, box.y + box.height - left],
}[turn];
```

- [ ] **Step 4:** Run the test again. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(pdf): write text, shapes and pictures into a PDF`.

### Task 3: The form's own fields

**Files:**

- Create: `frontend/web/src/lib/pdf-fields.ts`
- Modify: `frontend/web/src/lib/pdf-view.ts`, `frontend/web/src/lib/pdf-marks.ts`
- Test: `frontend/web/src/__tests__/lib/pdf-fields.test.ts`

**Interfaces:**

- Consumes: `PdfView`, `saveChanges`, `loadFont`.
- Produces: `PdfView.fields(page: number, turn: number): Promise<Field[]>` and

```ts
export type Field = {
  name: string;
  kind: 'text' | 'check' | 'radio' | 'choice';
  left: number; // points, as shown
  top: number;
  width: number;
  height: number;
  value: string | boolean;
  /** The radio button's own value, or the list to choose from. */
  option?: string;
  options?: { value: string; label: string }[];
  maxLength?: number;
  isMultiline?: boolean;
};
export async function fillFields(pdf: PDFDocument, values: Changes['values']): Promise<void>;
```

- [ ] **Step 1:** Write failing tests on a form made with pdf-lib that has one field of each kind
      and one text field with a box for each letter:
  - `fields` gives the right kinds, values and places, also on a page turned 90 degrees. Read-only,
    hidden and signature fields are left out.
  - Filled values are read back by `fields`, and the form can still be filled in.
  - A name of `Aŋŵ` shows as `Aŋŵ` in the field's `textContent`, not `A??`.
  - A radio group whose options have an `/Opt` list different from their stored values selects the
    button that was tapped.
  - Text longer than `maxLength` and letters the font lacks reject with a `FormProblem` that names
    the field.
- [ ] **Step 2:** Run the test file. Expected: FAIL.
- [ ] **Step 3:** Implement. Read from `page.getAnnotations()`. After each change call
      `updateAppearances(font)` on the field with the embedded font, and save with
      `updateFieldAppearances: false`, so the built-in font does not draw over it. When the form is
      flattened, pass the same option to `flatten`.
- [ ] **Step 4:** Run the test file and `pdf-marks.test.ts`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(pdf): fill in the fields of a PDF form`.

### Task 4: Signature

**Files:**

- Create: `frontend/web/src/components/pdf/signature-pad.tsx`, `frontend/web/src/lib/signature.ts`
- Test: `frontend/web/src/__tests__/components/signature-pad.test.tsx`

**Interfaces:**

- Consumes: `Shape`.
- Produces: `toShape(strokes: number[][][]): Promise<Shape | null>` and
  `<SignaturePad onDone={(shape: Shape) => void} />`.

- [ ] **Step 1:** Write failing tests:
  - `toShape` of two strokes gives one path with two closed parts. It starts at 0,0 and its width
    and height fit the drawing with no empty edge.
  - `toShape([])` and a single point both give `null`.
  - The "Use this signature" button is disabled until a stroke with movement is drawn. "Clear"
    disables it again.
- [ ] **Step 2:** Run the test file. Expected: FAIL.
- [ ] **Step 3:** Implement `toShape` with `getStroke` (`size: 4`), one outline for each stroke,
      joined and moved to 0,0. The pad is an `<svg>` 200px high, full width, with `touch-none`, a
      `border-control` outline and a line to sign on. Use `setPointerCapture` and
      `getCoalescedEvents()` where it exists. Ignore a second finger. Label it "Draw your
      signature".
- [ ] **Step 4:** Run the test file. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(pdf): draw a signature with a finger`.

### Task 5: Page with marks and fields

**Files:**

- Create: `frontend/web/src/components/pdf/page-marker.tsx`
- Test: `frontend/web/src/__tests__/components/page-marker.test.tsx`

**Interfaces:**

- Consumes: `PdfView`, `Size`, `Field`, `Mark`, `Ink`.
- Produces:

```tsx
<PageMarker
  view={PdfView}
  pages={number[]}          // the pages left, as original page numbers
  page={number}
  turn={number}
  marks={Mark[]}
  ink={Ink}
  selected={number | null}  // a mark's id
  values={Changes['values'] | null} // null: do not offer the fields
  disabled={boolean}
  onPage={(page: number) => void}
  onSize={(size: Size) => void}
  onSelect={(id: number | null) => void}
  onMarks={(marks: Mark[]) => void}  // once for each finished drag, for Undo
  onValue={(name: string, value: string | boolean) => void}
/>
```

- [ ] **Step 1:** Write failing tests with a fake `PdfView` of 300 by 500 points shown 600px wide:
  - Dragging a mark by 40px, 20px moves it by 20, 10 points and calls `onMarks` once.
  - A mark cannot leave the page.
  - Arrow keys move the selected mark by 1 point, and by 10 with Shift.
  - "Remove" deletes the selected mark. The "Size" slider changes `scale`, `size`, or a picture's
    width and height together.
  - Only marks on the open page show. Previous and Next skip deleted pages and stop at the ends. A
    typed page number opens that page; one out of range changes nothing.
  - "Zoom in" draws the page twice as wide and becomes "Zoom out".
  - A text field, tick box, radio button and list each call `onValue`. With `values` null there are
    no inputs, and `draw` is called with `fields` true.
- [ ] **Step 2:** Run the test file. Expected: FAIL.
- [ ] **Step 3:** Implement. Each mark is a `<button>` over the canvas with a hit area of at least
      44px and `touch-none`, so the page still scrolls with a finger anywhere else. Names:
      "Signature", "Tick", "Picture", or the text itself. Text uses the "Konza PDF" font with the
      same line height and letter spacing as the writer. Pictures use `mix-blend-multiply`. Fields
      are native inputs. If a field is less than 16px high on screen, tapping it zooms our page in
      first, so the iPhone does not zoom by itself. Remove, Size and the page buttons sit under the
      page.
- [ ] **Step 4:** Run the test file. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(pdf): move marks and fill in fields on a page`.

### Task 6: The workspace, and PDF Sign

**Files:**

- Create: `frontend/web/src/components/pdf/pdf-workspace.tsx`,
  `frontend/web/src/components/pdf/use-pdf.ts`, `frontend/web/src/tools/pdf-sign/pdf-sign.tsx`,
  `frontend/web/src/app/(tools)/pdf-sign/page.tsx`
- Modify: `src/tools/registry.ts`, `src/tools/guides.ts`, `src/components/tools/tool-picture.tsx`,
  `docs/TOOLS.md`, `docs/legal-review.md`
- Test: `frontend/web/src/__tests__/tools/pdf-sign.test.tsx`

**Interfaces:**

- Consumes: everything above, `FilePicker`, `ChoicePicker`, `PdfResult`, `Working`, `ErrorMessage`,
  `encodeImage`, `formatDate`, `today`.
- Produces:
  - `usePdf()`, returning
    `{ file, password, view, needsPassword, error, isOpening, choose(file, password?) }`. It closes
    the old view on a new file and on leaving, and ignores a slow answer for a file that was
    replaced.
  - `<PdfWorkspace canEdit={boolean} suffix="_signed" save="Save signed PDF" />`: the whole screen.
    `canEdit` adds the editor's buttons and fields. `Changes` is one state value with a list of
    earlier values for Undo.

- [ ] **Step 1:** Write failing tests with `pdf-view` and `pdf-marks` mocked:
  - Choose, draw, "Use this signature", then "Save signed PDF" calls `saveChanges` with one shape
    mark and offers `a_signed.pdf`.
  - The signature lands in view on the open page, 150 points wide or half the page, whichever is
    less. "Place it again" adds a second one on the open page. "Put on every page" adds one at the
    same place on each page that has none.
  - "Use a photo" adds a picture mark at most 1200 pixels wide. "Add today's date" adds text.
  - Black or blue ink applies to all marks except pictures.
  - "Undo" takes back a placed, moved and removed mark, one step at a time.
  - Any later change removes the old result, as in PDF Merge.
  - The saved file is opened again and its first changed page is shown above the payment. If it does
    not open, there is no download, only an error.
  - A locked file shows a "Password" field; a wrong one says so. A file with `canMark` false shows:
    "The author of this PDF does not allow changes."
  - `isSigned` shows: "This PDF already has a digital signature. Saving a change makes that
    signature invalid." `isFlattened` shows: "The form fields can no longer be typed into."
  - With unsaved changes, leaving the page asks first (`beforeunload`). After a download it does
    not.
- [ ] **Step 2:** Run the test file. Expected: FAIL.
- [ ] **Step 3:** Implement the workspace and the screen. Registry entry: name "PDF Sign",
      description "Draw your signature and put it on a PDF", category `pdf`, keywords `signature`,
      `sign`, `form`, `contract`, `stamp`, `isFree`, status `building`.
- [ ] **Step 4:** Write the guide. State that the signature is a drawing and not a certificate, that
      it is not saved, and that whoever receives the document decides if they accept it. Add
      electronic signatures to `docs/legal-review.md` as a question for the lawyer.
- [ ] **Step 5:** Run the test file and `registry.test.ts`. Expected: PASS.
- [ ] **Step 6: Browser check** at 360px, with a text PDF, a scan, a sideways page, a form and a
      locked file. Open each saved file in Chrome and in one other reader. Expected: everything is
      where it was put.
- [ ] **Step 7:** Set the status to `ready`, update `docs/TOOLS.md` and run `pnpm atlas`. Leave the
      Phone box empty.
- [ ] **Step 8:** Commit: `feat(pdf-sign): sign a PDF on the device`.

### Task 7: PDF Editor

**Files:**

- Create: `frontend/web/src/tools/pdf-edit/pdf-edit.tsx`,
  `frontend/web/src/app/(tools)/pdf-edit/page.tsx`
- Modify: `src/components/pdf/pdf-workspace.tsx`, and the same registry, guide, picture and
  `docs/TOOLS.md` files as task 6
- Test: `frontend/web/src/__tests__/tools/pdf-edit.test.tsx`

**Interfaces:**

- Consumes: `<PdfWorkspace canEdit suffix="_edited" save="Save PDF" />`, `tick`, `Textarea`.

- [ ] **Step 1:** Write failing tests:
  - "Add text" adds a 12-point mark and moves focus to a "Text" box under the page. Typing changes
    the mark, over several lines too. "Space between letters" changes `spacing`. Empty text marks
    are left out on save.
  - "Add tick" adds a shape mark on the open page.
  - Filling a field puts it in `values`. "Undo" takes back a whole field, not one letter.
  - "Delete page" drops the page and its marks and opens the next one. It is disabled on the last
    page left. "Undo" brings both back.
  - "Turn page" adds 90 degrees. It is disabled when the page has marks, with the note "Turn the
    page before you add to it."
  - With `canChangePages` false, neither page button shows.
  - A `FormProblem` from saving shows its own message.
  - The Sign screen shows none of these.
- [ ] **Step 2:** Run the test file. Expected: FAIL.
- [ ] **Step 3:** Implement. Registry entry: name "PDF Editor", description "Fill in a PDF form, and
      delete or turn pages", category `pdf`, keywords `edit`, `fill`, `form`, `text`, `tick`,
      `rotate`, not `isFree`, status `building`. The guide says plainly that it cannot change text
      that is already in the PDF.
- [ ] **Step 4:** Run the test file, `pdf-sign.test.tsx` and `registry.test.ts`. Expected: PASS.
- [ ] **Step 5: Browser check** as in task 6, and fill in one real form from start to end at 360px.
- [ ] **Step 6:** Set the status to `ready`, update `docs/TOOLS.md` and run `pnpm atlas`.
- [ ] **Step 7:** Run `pnpm lint`, `pnpm type-check` and `pnpm build`. Ask the user before
      `pnpm test:coverage`, which CI needs at 85%.
- [ ] **Step 8:** Commit: `feat(pdf-edit): fill in a PDF on the device`.

### Task 8: Compare with Adobe

**Files:**

- Create: `docs/pdf-comparison.md`

- [ ] **Step 1:** Collect ten files with no personal details: a fillable form, a flat form, a form
      with one box for each letter, a scan, a sideways scan, a 50-page contract, a locked file, a
      signed file, a file with radio buttons and lists, and an XFA form.
- [ ] **Step 2:** Run all ten through Konza at 360px. Write down for each: does it work, the taps
      from open to saved, the seconds to the first page, and how the result looks in two readers.
- [ ] **Step 3:** The user runs the same ten on a real, cheap Android phone, in Konza and in Adobe
      Acrobat Reader. Fill in the table.
- [ ] **Step 4:** Fix every file where Konza is worse at filling in or signing, or list it as a
      known limit in `docs/TOOLS.md`. Make no claim about Adobe on the site.
- [ ] **Step 5:** Commit: `docs(pdf): compare the PDF tools with Adobe`.
