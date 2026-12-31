# Tool checklist

Updated 2026-12-23. Change a tool's row in the same commit as the tool.

| Box             | Ticked when                                          |
| --------------- | ---------------------------------------------------- |
| **Screen**      | The user can give it input and start it              |
| **Real result** | The output is correct, not simulated                 |
| **Download**    | The user can save the result                         |
| **Tests**       | It has tests and counts toward the 85% coverage gate |
| **Phone**       | Someone has used it on a real, cheap Android phone   |
| **Payment**     | It can be paid for, or is free (`isFree`)            |

A tool is shown as ready once the first four are ticked.

## Stage 1: runs fully in the browser

Built first, in this order. None of these needs a server.

| #   | Tool                          | Screen | Real result | Download | Tests | Phone | Payment | Done |
| --- | ----------------------------- | :----: | :---------: | :------: | :---: | :---: | :-----: | ---- |
| 1   | Image Compress                |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |
| 2   | PDF Merge                     |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |
| 3   | PDF Split                     |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |
| 4   | Images to PDF (`pdf-convert`) |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |
| 5   | Image Resize                  |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |
| 6   | Image Convert                 |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |
| 7   | Invoices, quotes, receipts    |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |
| 8   | CV and cover letter           |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |
| 9   | QR Code                       |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |
| 10  | Passport and ID photos        |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |
| 11  | Background Removal            |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |
| 12  | PDF Compress                  |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |
| 13  | Building materials estimator  |   ✅   |     ⬜      |    ✅    |  ✅   |  ⬜   |   ✅    | 4/6  |
| 14  | Text Extractor                |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |
| 15  | PDF Sign                      |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |
| 16  | PDF Editor                    |   ✅   |     ✅      |    ✅    |  ✅   |  ⬜   |   ✅    | 5/6  |

### What each one still needs

- **Image Compress:** a check on a real phone. It also shrinks photos to fit 1920×1920; decide
  whether users should control that.
- **PDF Merge, PDF Split:** a check on a real phone. They use `@cantoo/pdf-lib`, a maintained copy
  of `pdf-lib`. Files locked with a password are refused. Fillable form fields may stop being
  fillable.
- **Images to PDF:** a check on a real phone. PDF to images needs a PDF renderer and is not started.
  PDF to Word is not realistic in a browser, so it is out of this stage.
- **Image Resize:** a check on a real phone. With both sides filled in, it crops from the middle.
- **Image Convert:** a check on a real phone. iPhones cannot write WebP, so that choice fails there
  with a message.
- **Invoices, quotes, receipts:** a check on a real phone, and ZRA's answer on who may use a plain
  invoice (see [legal review](legal-review.md)). The PDF shows Western letters only; other
  characters are refused with a message. No logo, discount or VAT.
- **CV and cover letter:** a check on a real phone. Three styles, no photo. Western letters only, as
  in the invoice tool. Nothing typed is saved, so a closed page means typing it again. Writing help
  is built but off: see stage 2.
- **QR Code:** a check on a real phone, including a scan of a printed code. Links and text only.
- **Passport photos:** a check on a real phone, and a printed sheet measured with a ruler. The size
  for a Zambian passport is not confirmed: photo websites disagree and no official page was found.
  The tool tells people to ask their office. Ask the Passport Office, then name the size. The
  background is not changed.
- **Background Removal:** a check on a cheap phone, for speed and memory: a photo takes about 2
  seconds on a computer. Uses the U-2-Netp model (Apache 2.0) with `onnxruntime-web`. The first use
  downloads about 8 MB, all from our own server, and the page says so. That needs a host that
  compresses `.wasm` files; without it, it is 19 MB. The preview before payment is large, so that
  people can judge the edges.
- **PDF Compress:** a check on a real phone, with a long scan. It makes the pictures smaller and
  leaves text alone, so a PDF without large pictures is refused before payment. It skips pictures in
  CMYK, black and white, with few colors, or packed with a predictor. A digital signature in the PDF
  stops being valid. Files locked with a password are refused.
- **Estimator:** built at `/materials-estimator`, but not linked. A quantity surveyor has to confirm
  [the figures](materials-estimator.md) first: those for mortar and plaster rest on one cement maker
  in Namibia. No prices, because nobody keeps a price list up to date.
- **Text Extractor:** a check on a real phone, with real photos and a slow connection. Uses
  `tesseract.js`. The first use downloads about 4.5 MB, all from our own server; the page says so.
  English only: Zambian languages use the same letters and come out with more mistakes. No
  handwriting and no scanned PDFs. The host must not rename or unpack `/ocr/eng.traineddata`.
- **PDF Sign:** a check on a real phone, with a long scan, and an answer on electronic signatures
  (see [legal review](legal-review.md)). It puts a drawn or photographed signature on the page; it
  is not a digital signature with a certificate. Pages are shown with `pdfjs-dist`. A locked file
  opens with its password, and the new file gets the same one.
- **PDF Editor:** the same checks, and typing with a phone's keyboard open. It fills in form fields,
  adds text, ticks and signatures, and turns or deletes pages. Added text can be bold, italic,
  underlined, serif, aligned and in four colors. Android has no Times font, so serif text may look a
  little wider while typing there; "See the new PDF" shows the real one. It does not change words
  that are already in the PDF. When something is put on top of a field, or a page is deleted, the
  fields become plain content; the page says so.

## Stage 2: needs the backend

| Job                        | Why a browser cannot do it                            | Done                         |
| -------------------------- | ----------------------------------------------------- | ---------------------------- |
| Payment                    | The provider's secret key must stay on a server       | Built, not tried with Lipila |
| CV writing help            | The AI company's secret key must stay on a server     | Built, not tried with Claude |
| Word to PDF                | Needs a program such as LibreOffice                   | 0%                           |
| Transcription, translation | Needs a paid service or a model too large for a phone | 0%                           |

## Before launch

- [x] Payment flow chosen and built (see [architecture](architecture/00-system.md#payment))
- [ ] One real payment through Lipila on each network: Airtel, MTN and Zamtel
- [ ] Privacy policy and terms reviewed. Drafts are at `/privacy` and `/terms`; see
      [what to review](legal-review.md)
- [x] A support contact: support@inter-webb.com
- [x] Final icon
- [x] Share image. Its source, with the command that draws it, is `docs/brand/share-image.html`
- [ ] The site live at the address in `frontend/web/src/lib/site.ts`
- [ ] The site added to Google Search Console and Bing Webmaster Tools, with `/sitemap.xml`
