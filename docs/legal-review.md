# Terms and privacy: what to review

The drafts are the pages themselves: `frontend/web/src/app/(tools)/terms/page.tsx` and
`privacy/page.tsx`. They describe what the code does on 2026-12-19. Nobody with legal training has
read them. Both pages say that they are drafts; remove that line from
`components/layout/legal-page.tsx` after the review.

## Facts to fill in

- The legal name, registration number and address of the business that runs Konza. The drafts name
  only Konza and the support address.
- Which companies host the site and the API, in which countries, and how long they keep logs.
- How long support emails and payment records are kept.

## Questions for a lawyer

- Does the business have to register under the Data Protection Act, 2021, and does it need consent
  or only a notice before it passes a phone number to Lipila?
- Writing help in the CV tool sends what a person typed about their work to Anthropic, outside
  Zambia. Is a notice beside the button enough, or is consent or an approval for the transfer
  needed?
- "We store nothing" covers our own systems. Lipila and the mobile networks keep payment records,
  and we can see them in the Lipila dashboard. Is the wording clear enough?
- Do consumer protection and electronic commerce laws give buyers of a digital result rights that a
  no-refund rule cannot take away?
- Konza gives no refunds, also not for a payment that expired after 24 hours. Is that allowed, and
  is the line above the pay button enough notice? What must happen after a double charge or a broken
  file?
- Is the limit on our responsibility valid in Zambia?
- Do the pages need a minimum age?
- The invoice tool prints "This is not a ZRA tax invoice" and has no VAT, because VAT-registered
  businesses must use ZRA Smart Invoice. Published guides disagree on whether other businesses must
  too. Ask ZRA, and check that the wording is enough.
- PDF Sign puts a picture of a signature on a page, with no certificate and no proof of who signed.
  For which documents is that enough in Zambia, and does the page have to say where it is not?
- Does each payment need a tax invoice or receipt (ZRA)?

## Promises the business must keep

- Someone reads support@inter-webb.com and, when a paid download fails, finds the payment in the
  Lipila dashboard and helps the payer get their result.
- If the code starts to store or log anything new, update the privacy page in the same commit.
