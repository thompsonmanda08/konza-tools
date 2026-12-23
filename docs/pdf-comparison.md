# PDF Sign and PDF Editor next to Adobe Acrobat Reader

The goal is to fill in and sign a form on a cheap phone with less trouble than in Adobe's app. This
page records what was tested. Nothing here may be used on the site as a claim about Adobe.

## How it was tested

- **Konza:** 2026-12-23, a production build in Chrome on a computer, with a screen of 360px and
  touch. This says nothing about the speed of a phone.
- **Adobe:** not tested yet. It needs a person with a real, cheap Android phone, who runs the same
  files in both apps and fills in the empty columns.

The files are made up and hold no personal details.

## Results

| File                          | Konza                                                                        | Konza on a phone | Adobe on the same phone |
| ----------------------------- | ---------------------------------------------------------------------------- | ---------------- | ----------------------- |
| Letter with text only         | Signed, dated and saved                                                      |                  |                         |
| Form with fields              | Filled in, with text on top, and saved                                       |                  |                         |
| One box for each letter       | Each letter in its box                                                       |                  |                         |
| Radio buttons and lists       | The right one is chosen in the new file                                      |                  |                         |
| Scan of one page, 1 MB        | Opens and can be signed                                                      |                  |                         |
| Sideways page                 | The signature is upright, where it was put                                   |                  |                         |
| Contract of 50 pages          | One page turned, one deleted, a tick put on every page                       |                  |                         |
| Locked with a password        | Opens with the password; the new file has the same one                       |                  |                         |
| Already signed digitally      | Opens, and says that a change makes that signature invalid. Saving not tried |                  |                         |
| Form for Adobe's desktop only | Refused, with the reason                                                     |                  |                         |

To sign takes five taps after the file is chosen: Sign, draw, Use this signature, Save, Download.

## Still to do

- Fill in the two empty columns. Write down the taps, the seconds until the first page, and whether
  the new file looks right in Adobe and in Google Drive.
- Open the saved files in a reader that does not use pdf.js. So far they were read back only with
  the library that Konza itself uses.
- For each file where Konza is worse: fix it, or name the limit in [the checklist](TOOLS.md).
