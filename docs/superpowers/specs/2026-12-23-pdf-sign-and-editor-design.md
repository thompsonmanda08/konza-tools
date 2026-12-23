# PDF Sign and PDF Editor: design

## Why

People get a form or letter as a PDF on a cheap phone. They need to fill it in, sign it and send it
back without printing. The editor is for filling in forms. That is an assumption to confirm.

## What we build

One PDF workspace, opened from two pages.

**PDF Sign** (`pdf-sign`): draw a signature, or use a photo of one or of a company stamp. Place it,
move it, size it, or put it on every page. Add today's date.

**PDF Editor** (`pdf-edit`): all of that, and fill in the form's own fields, add text and ticks
anywhere, delete and turn pages.

PDF Sign is free (`isFree`). PDF Editor asks for payment like the other paid tools.

Both work on the phone. Nothing is uploaded or kept, including the signature.

## What "better than Adobe" means here

Better for one job: getting a form filled in, signed and sent back from a cheap phone. Task 8 tests
it with the same ten files in both apps. We aim to win on:

- no account and no app to install, and the file never leaves the phone
- a first page in under 4 seconds on a slow phone
- fewer taps from opening a file to saving it
- forms with one box for each letter, a signature on every page, and letters such as ŋ and ŵ

We will not match Adobe's paid apps on rewriting text, certificate signatures, true redaction or
reading scans. The pages must not claim that we do.

## Not in this version

- Rewriting text that is already in the PDF. PDFs often hold only the letters they use, and lines do
  not reflow.
- Cover-up boxes. The text underneath can still be copied, so a box would give false safety.
- Typed signatures, certificate signatures, reordering pages.
- Adobe's older XFA forms, which pdf-lib cannot write. They get a clear message.

## Tools chosen

Sizes are gzip, measured on 2026-12-23.

| Job                 | Choice                                                          | Why                                                                                                                                            |
| ------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Show a page         | `pdfjs-dist` 6.5.438, `legacy` build                            | 552 KB (156 + 396 worker). Apache 2.0. Maintained by Mozilla                                                                                   |
| Write the PDF       | `@cantoo/pdf-lib`, already installed                            | Keeps the original pages and adds to them                                                                                                      |
| Draw the signature  | `perfect-freehand` 1.2.3                                        | 2 KB, MIT. Gives an outline, so the signature goes into the PDF as a sharp vector shape, not a picture                                         |
| Letters             | Liberation Sans (in `pdfjs-dist`) with `@cantoo/fontkit` 2.0.12 | 219 KB (90 + 129), only when text is added or a field is filled. Shows ŋ, ŵ and accents. The screen uses the same font, so the preview matches |
| Move and size marks | Pointer events and a native slider                              | Nothing to download, works with the keyboard                                                                                                   |

Passed over:

- **PDFium** (`@embedpdf/pdfium` 2.1 MB, `@hyzyla/pdfium` 2.4 MB): about four times the download.
  This is the fallback if pdf.js is too slow on a real phone.
- **MuPDF:** AGPL license.
- **`signature_pad`** (5 KB): good, but it would add the signature as a picture or as many small
  strokes.
- **pdf.js's own editor:** made for its full desktop viewer.

The legacy build supports Chrome 125 and Safari 18 or later. An older iPhone gets a message, not a
blank page.

## Approaches

1. **Show one page, lay marks over it, write them with pdf-lib.** Chosen. The original text stays
   text and the file stays small.
2. Turn each page into a picture and draw on that. Simple, but text can no longer be searched, files
   grow and print gets blurry.
3. Do it on the server. Breaks the rule that files never leave the phone.

## How it behaves

- **One page at a time,** with Previous, Next and a page number to type. One canvas, so little
  memory.
- **Little scrolling.** The page and a bar of tools share the screen. The signature box, the text
  box, turning or deleting a page, and the look at the new PDF open in a dialog.
- **Zoom.** At 360px an A4 page shows 12pt text about 6px high. A Zoom in button doubles the page in
  a box that scrolls sideways.
- **Real form fields** become real inputs over the page, with the phone's own keyboard and pickers.
- **Marks** are measured in points from the top left of the page as shown. Saving turns them into
  PDF positions.
- **Undo** takes back the last change, whatever it was.
- **The result is shown before payment** by opening the saved file again, so a file that does not
  open is never sold.
- **Forms stay fillable when they can,** because the next person may have to fill in their part. The
  form is flattened (its fields become plain page content) only when a mark lies on a field, or when
  pages are copied. The page says so when it happens.
- **Deleted pages are really gone.** Pages are copied to a new file. Removing them in place leaves
  their text inside the file.
- **Locked files** ask for the password, and the new file gets the same password. A file that opens
  freely but forbids changes is refused.
- **A PDF that already has a digital signature** gets a warning, because saving makes it invalid.

## Checked, and not yet checked

Checked in a throwaway script:

- Marks land in the right place on cropped pages turned 0, 90, 180 and 270 degrees, and on pages
  that leave a changed drawing matrix behind.
- An empty field with a background hides a mark drawn on the page.
- `removePage` leaves the deleted text in the file; `copyPages` to a new file does not.
- A locked file that is loaded and saved in place opens in pdf.js but not in pdf-lib, not even with
  its password. Copied to a new file and locked again, it opens in both.
- Without an embedded font, a field filled with ŋ shows `?`, with no error.
- A picture drawn with the Multiply blend mode lets the page show through its white parts.

Not checked: that Next.js bundles the pdf.js worker, and speed on a slow phone. Task 1 settles the
first and estimates the second.
