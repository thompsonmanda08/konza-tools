# PDF Editor: change existing words, a better toolbox, rich text

Builds on [the first design](2026-12-23-pdf-sign-and-editor-design.md). It replaces three things
there: "Rewriting text that is already in the PDF" under "Not in this version", the line that we
will not match Adobe on rewriting text, and the dialog for typing text. The rest still holds.

## Why

The editor can only add things on top of a PDF. People want to correct what is already there: a
name, a date, an amount. Its toolbox is the same eight buttons whatever is selected, its controls
are spread over the screen, and added text has one look.

## Goals

- Tap words that are in the PDF, type, and get a PDF in which only those words changed.
- One toolbox that shows what fits the selected item.
- Typing on the page, not in a dialog.
- Bold, italic, underline, color, size and alignment for text.

## Not in this version

- Text that flows on to the next line or page.
- Words in scans (they are pictures), adding or replacing pictures, tables as tables.
- Different looks inside one added text. The look belongs to the whole text.
- Words in a PDF with a digital signature. The editor refuses, with the reason. Adding text, ticks
  and signatures to such a file still works, with the warning it has now.

## What would make it a failure

- Anything the user did not edit changes. This was the owner's own condition.
- The saved file shows empty boxes, or other words than the user typed.
- The old words of an edited line are still in the new file at that place, shown or hidden. The same
  words elsewhere, such as in the title or on another line, are not touched.
- The page claims that every PDF can be edited.

## Approaches

| Approach                                                                                  | For                                                         | Against                                                                                                                  |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **1. Replace only the drawing instructions of the changed words**, with `@cantoo/pdf-lib` | The rest of the page keeps its instructions. No new package | We read fonts and letter codes ourselves, so some PDFs cannot be edited                                                  |
| 2. PDFium (`@embedpdf/pdfium`)                                                            | Reads more kinds of PDF                                     | Writes the instructions of the edited page again. About 2.1 MB more to download. Needs its own answer to missing letters |
| 3. A bought editor, MuPDF or BentoPDF                                                     | Ready-made                                                  | Price by quote, or an AGPL license, which clashes with our MIT code                                                      |

Approach 1 is chosen. The owner asked that the file stays as it was uploaded, apart from the edits.
A throwaway test on 2026-12-30 made ten edits in six PDFs with approaches 1 and 2. Approach 1 got
all ten right, left other pages identical and removed the old words. Approach 2 got seven right: the
other three needed letters that the PDF's font lacked, and a second font was not tried there.

The six files were made by Chrome, by Windows "Print to PDF" and by pdf-lib. **Files from Word,
banks and accounting programs are not tested yet.** They must be before release, see "Release".

## The uploaded file

- It is never changed while editing. Edits are a list next to it, as they are now, so Undo is exact.
- The new file is made when the user presses Save, from the uploaded bytes and the list.
- Unedited pages keep the same instructions and look the same. On an edited page, only the
  instructions of the edited line change.
- The new file is not the same byte for byte. Adding changes to the end of the file would keep every
  old byte, but also the old words, which anyone could bring back.
- Locked files and deleted pages are copied to a new file, as they are now.

## Changing existing words

**Finding lines.** When a page opens in PDF Editor, we read its drawing instructions and group them
into lines: same direction, same baseline, no gap wider than about one letter height. Columns and
table cells are so kept apart. Form fields and added items lie above lines.

**Picking a line.** At 360px a line of 12-point text is about 6px high, too small for a finger. So a
tap picks the nearest line within 22px, and the page zooms in on it. If it was the wrong one, the
lines are now large enough to tap the right one. A tap is not a drag, so the page still scrolls. For
the keyboard and screen readers each line is a button that shows only when it has focus. These
buttons are smaller than 44px; the tap on the page is what makes up for that.

**Editing.** A tap opens a field on the line with its words. Done, or a tap elsewhere, keeps the
change. Escape drops it. An empty field removes the words. Undo and Redo treat one visit to a line
as one step. The line can be opened again, and offers "Put back the old words".

**What is written.** We compare the old and new line and replace only the part that differs. The
font, size, color and letter spacing at that place are kept. What follows on the same line moves
along. Other lines do not.

**Missing letters.** A PDF often holds only the letters it uses. If the font lacks a letter, or we
cannot be sure that it has it, the changed words get a similar font: Liberation Sans, or the
built-in Times for fonts with serifs, in the same weight and slant. Times has Western letters only,
so other letters use Liberation Sans. The editor says: "This PDF does not have all these letters.
The new words use a similar font."

**Too long.** If the line would run past the edge of the page or into something on the same line,
the editor says so before the change is kept, and the user can keep it or shorten it.

**What is shown.** After a change, the page on the screen is drawn from a temporary copy of that one
page with the real change in it. Nothing is covered up, so what the user sees is what is saved.

**Lines we cannot edit.** They get no button. If a page has any, a tap on "Why can't I edit some
words?" lists the reasons in plain words. These are refused:

- pages without text (scans), and the invisible text that scanners put over them
- text in a block that is used more than once (form XObject), because other places would change too.
  A block that is used once may be edited if that turns out small to build; the builder decides
- fonts where neither the font's own letter map (`ToUnicode`) nor a standard encoding, with its
  `Differences`, tells which letter a code is. Fonts without `ToUnicode` but with a standard
  encoding, such as plain Helvetica, must work
- Type 3 fonts, vertical text, right-to-left text
- text that is drawn twice to look bold
- a file whose author does not allow changing its contents. This needs a check of its own: the two
  we have also say yes when only notes, form filling or page order are allowed
- a file with a digital signature

**Copies of the words.** A PDF can hold the words again for screen readers (`ActualText`, `Alt`) on
the edited text. Those of the edited line are removed with it. Titles and bookmarks are not changed.

**Proof before payment.** Before a file is offered, it is opened again and each edited line is read
back. If it does not say what the user typed, saving stops with a message that names the line. The
work stays on the screen. Reading back does not prove that a letter is drawn, so a letter is only
written in a font that has a shape for it; if that cannot be checked, the similar font is used.

## Changing the look of existing words

Bold, italic, underline, color, size and a Move button also work on an existing line. The first such
change takes the line out of the page and puts an added text with the same words, size, color and
place there. Size and color are kept exactly, also when they are not among our choices. Serif text
stays serif. A line that is not level on the page as shown can have its words changed, but not its
look. From then on it is an added text. It uses our fonts, and the editor says so once: "This line
now uses a similar font." Undo brings the original line back. A line with several looks becomes one
look, the one it starts with.

This keeps one way to style text, not two.

## Added text

| Option    | Choices                                                                                                                                                                            |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Font      | Plain (Liberation Sans) or Serif (the built-in Times, nothing to load). A serif text with letters that Times lacks is saved, and shown, in Liberation Sans, and the editor says so |
| Weight    | Bold, italic, or both, for both fonts. Liberation Sans comes in four files of 135 to 160 KB; each is loaded only when it is used                                                   |
| Underline | A thin line under each line of text                                                                                                                                                |
| Color     | Black, blue, red, green. Print inks, not screen colors                                                                                                                             |
| Size      | 6 to 48 points, in steps of 1                                                                                                                                                      |
| Alignment | Left, center, right. Only offered for text of several lines, next to the widest one                                                                                                |
| Spacing   | Space between letters, as now, for forms with a box for each letter                                                                                                                |

The user types on the page, in place. New text starts with the look that was used last on this file.
The date is text, so it has the same options.

Color belongs to each item: text, signature and tick. The one ink for the whole file goes away.
Signatures and ticks get black and blue only. A new item takes the color used last for its kind:
text, or signatures and ticks. Values of form fields are not affected.

## The toolbox

One bar under the page, always in reach. Its tools take at most two rows at 360px, below the row
with the page number. While the phone's keyboard is open, the row with the page number is hidden.

```
Nothing selected                      Added text selected
┌──────────────────────────────┐      ┌──────────────────────────────┐
│                              │      │  ┌─────────────┐             │
│  Invoice to: John Banda      │      │  │ Paid in full│◢            │
│                              │      │  └─────────────┘             │
├──────────────────────────────┤      ├──────────────────────────────┤
│  ‹   1 of 3   ›   ⊕   ↶   ↷  │      │  ‹   1 of 3   ›   ⊕   ↶   ↷  │
├──────────────────────────────┤      ├──────────────────────────────┤
│ Text  Sign  Tick  Date  Page │      │  B   I   U   A−  A+   ●      │
└──────────────────────────────┘      │  Align  More  Delete   Done  │
                                      └──────────────────────────────┘
```

- **Nothing selected:** Text, Sign, Tick, Date, Page. PDF Sign shows Sign and Date only. A short
  line above the bar says once: "Tap any words to change them." It comes with part 2 of the release.
- **Existing line open:** Delete and Done. Part 3 adds B, I, U, A−, A+, color and Move.
- **Signature, picture or tick selected:** smaller, larger, color (not for pictures), Put on every
  page, Delete, Done.
- **More** opens a dialog with the font, letter spacing and Put on every page.
- **Undo and Redo** sit next to the page number, in both tools. A new change clears Redo.
- **Resizing** is by a corner handle and by the smaller and larger buttons, which also serve the
  keyboard. They replace the slider.
- Dialogs stay for drawing a signature, page actions, More and looking at the new PDF.

**Phone keyboard.** The edited words stay visible above the keyboard, and the bar sits right above
it where the browser allows. If words would be under 16px high on the screen, the page zooms in, or
an iPhone would zoom by itself. The zoom is twice the size today, which is too little for 12-point
text at 360px, so it needs more steps.

**Accessibility.** Every button is at least 44px and has a name. Lines are reached with Tab, in the
order they are drawn. Messages are announced. Color is also said in words.

## Limits on weight

- No new package. PDF Sign loads nothing more than now until the user makes the date bold or italic.
- Lines are read only in PDF Editor, one page at a time. Taking longer than one second on a slow
  phone must not hold up showing the page or filling in fields.

## Text on the site

The tool's description, guide, search text and the row in `docs/TOOLS.md` say that words can be
changed in most PDFs that were made on a computer, not in scans or signed files, and that a similar
font may be used. "Most" is only written if the real files below bear it out. The answer to "Can I
change the words that are already in the PDF?" in `guides.ts` is now wrong and must change with the
release, not before.

This makes it easier to alter payslips, bank statements and certificates. So, decided by the owner
on 2026-12-30:

- The page says: "Only change documents you have the right to change." It comes with part 2.
- `docs/legal-review.md` asks whether the terms cover this. Part 2 is not released before the
  answer. Part 1 does not wait for it.

## Release

Order, each part usable by itself:

1. The toolbox, Redo, typing on the page, and rich text for added text.
2. Changing existing words.
3. Changing the look of existing words.

Part 2 starts with real files, because our own six prove little. We need at least five PDFs that we
did not make, among them one from Word and one from an accounting program or a bank, with nothing
confidential in them. The owner supplies them. The first step of part 2 is to read them and count
the lines that can be edited.

- **Go on** if at least four in five lines of text can be edited in at least four of five files.
- **Otherwise stop,** and bring the owner the reasons and the choice: read more kinds of font, take
  PDFium for those files, or release with a narrower promise.

Before release, an edit in each file is either right or refused. One wrong result blocks the
release. The files do not go into this public repository. Part 1 needs none of this and can start at
once.

## Left to the builder

- File layout, names and types, and how lines are read from the page.
- The exact distances that decide what one line is.
- Icons, exact inks and wording, within the design system.
