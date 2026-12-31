import type { Metadata } from 'next';

import { tools } from './registry';

/**
 * What search engines and first-time visitors read about a tool. Server only:
 * a phone should not download the text of every tool with each page.
 *
 * Use the words people type into a search. Write nothing the tool does not do,
 * and put "free" in the title only when the tool has `isFree`.
 */
export type Guide = {
  /** Title in search results. " | Konza" is added, so stay under 53 letters. */
  title: string;
  /** Text under the title in search results. Under 160 letters. */
  description: string;
  /** Heading above the steps. */
  how: string;
  steps: string[];
  questions: { ask: string; answer: string }[];
};

export const guides: Record<string, Guide> = {
  invoice: {
    title: 'Invoice, Quotation & Receipt Maker',
    description:
      'Make an invoice, quotation or receipt in kwacha on your phone and save it as a PDF. Add your TPIN. Totals are added up for you. No account.',
    how: 'How to make an invoice, quotation or receipt',
    steps: [
      'Choose invoice, quotation or receipt, then fill in your business and your customer.',
      'Add each item with its quantity and price in kwacha. The total is worked out for you.',
      'Make the PDF, then send it on WhatsApp or by email, or print it.',
    ],
    questions: [
      {
        ask: 'Is this a ZRA tax invoice?',
        answer:
          'No. It has no VAT, and the PDF says that it is not a tax invoice. If your business is registered for VAT, use ZRA Smart Invoice. If you are not sure which one you need, ask ZRA.',
      },
      {
        ask: 'What is the difference between a quotation, an invoice and a receipt?',
        answer:
          'A quotation tells the customer the price before the work. An invoice asks for the payment. A receipt shows that the customer has paid.',
      },
      {
        ask: 'Do I need a TPIN?',
        answer:
          'Not to use this tool. If you have a TPIN, you can add it and it prints under your business name.',
      },
    ],
  },
  'cv-builder': {
    title: 'CV Maker & Cover Letter for Jobs',
    description:
      'Write a CV or a job application letter on your phone and save it as a PDF, ready to email or print. Three clean styles. No account needed.',
    how: 'How to write a CV on your phone',
    steps: [
      'Choose CV or cover letter, and one of three styles.',
      'Fill in your details, work and school. Put the newest job first.',
      'Make the PDF, then read it once more before you send it.',
    ],
    questions: [
      {
        ask: 'What should a CV have?',
        answer:
          'Your name, phone and email, a few words about you, your work, your education, your skills and your references. Keep it to one or two pages, and change it to fit each job.',
      },
      {
        ask: 'Can I write a job application letter too?',
        answer:
          'Yes. Choose the cover letter. Say which job you want, why you fit it, and how to reach you.',
      },
      {
        ask: 'Is my CV saved on your website?',
        answer:
          'No. We do not save what you type, and it is gone when you close the page. Save the PDF before you leave.',
      },
    ],
  },
  'passport-photo': {
    title: 'Passport Photo Maker: Print at Home',
    description:
      'Turn a phone photo into passport, visa or ID photos. Crop to 35 × 45 mm, 2 × 2 inches or your own size, then print a sheet on photo paper or A4.',
    how: 'How to make passport photos with your phone',
    steps: [
      'Take a photo in good light, in front of a plain white wall.',
      'Choose the size your office asks for, then fit the head in the oval.',
      'Save one photo to send online, and a full sheet to print.',
    ],
    questions: [
      {
        ask: 'What size is a Zambian passport photo?',
        answer:
          'Ask the Passport Office before you print. Websites give different sizes and we found no official page. You can choose 35 × 45 mm, 51 × 51 mm, or type in any size from 20 to 90 mm.',
      },
      {
        ask: 'How do I print the photos at the right size?',
        answer:
          'Print the sheet at 100% or "actual size". With "fit to page" the photos come out at the wrong size. Any print shop can print the PDF for you.',
      },
      {
        ask: 'Can it make the background white?',
        answer:
          'Not here. Use the Background Removal tool first and choose White, then bring that photo to this page. Check that your office accepts a changed background.',
      },
    ],
  },
  'pdf-sign': {
    title: 'Sign PDF Free: Draw Your Signature on a PDF',
    description:
      'Sign a PDF on your phone with your finger. Add a stamp or the date, on one page or on all. Free, no account, and nothing is uploaded.',
    how: 'How to sign a PDF on your phone',
    steps: [
      'Choose a PDF and open the page to sign.',
      'Draw your signature with a finger, or use a photo of a signature or company stamp.',
      'Drag it into place and set its size. Put it on every page if you need to.',
      'Save the signed PDF and check it.',
    ],
    questions: [
      {
        ask: 'Is this a digital signature with a certificate?',
        answer:
          'No. It is a drawing of your signature on the page, like signing on paper and scanning it. The person who receives the document decides if they accept it. If you are not sure, ask them first.',
      },
      {
        ask: 'Do you keep my signature or my PDF?',
        answer:
          'No. Both stay on your phone and are gone when you close the page.',
      },
      {
        ask: 'Can the next person still fill in the form?',
        answer:
          'Yes, unless you put your signature on top of a form field or the PDF has a password. Then the form fields can no longer be typed into, and the page tells you.',
      },
    ],
  },
  'pdf-edit': {
    title: 'PDF Editor: Fill In a PDF Form on Your Phone',
    description:
      'Fill in a PDF form on your phone. Type in its fields or anywhere on the page, add ticks and a signature, delete and turn pages. No account.',
    how: 'How to fill in a PDF form',
    steps: [
      'Choose a PDF. If it has form fields, tap them and type.',
      'If it has no fields, add text and ticks and drag them into place. Tap Text and type on the page.',
      'Make your text bold, larger or another color with the buttons below the page.',
      'Turn or delete pages, and add your signature.',
      'Save the new PDF and check it.',
    ],
    questions: [
      {
        ask: 'Can I change the words that are already in the PDF?',
        answer:
          'No. You can add to a page, but not rewrite it. To change the words, ask the sender for the Word file.',
      },
      {
        ask: 'How do I fill in a form with a box for each letter?',
        answer:
          'Add your text and tap More. Then move "Space between letters" until each letter sits in its box.',
      },
      {
        ask: 'Is a deleted page really gone?',
        answer:
          'Yes. The new PDF is made from the pages you keep, so the deleted page is not inside it. Your first file does not change.',
      },
    ],
  },
  'pdf-merge': {
    title: 'Merge PDF Files Free: Join PDFs on Your Phone',
    description:
      'Join your CV, NRC copy and certificates into one PDF, in the order you want. Free, no account, and your files never leave your phone.',
    how: 'How to join PDF files into one',
    steps: [
      'Choose two or more PDF files.',
      'Move them into the order you want.',
      'Join them and save the new PDF.',
    ],
    questions: [
      {
        ask: 'Can I join my CV and certificates for a job application?',
        answer:
          'Yes. Choose them all and put the letter or CV first. If a certificate is a photo, turn it into a PDF first with the Images to PDF tool.',
      },
      {
        ask: 'Why can it not read my PDF?',
        answer:
          'It may be damaged or locked with a password. Remove the password first, or ask for an unlocked copy.',
      },
    ],
  },
  'pdf-split': {
    title: 'Split PDF Free: Take Out the Pages You Need',
    description:
      'Take one page or several out of a PDF and save them as a new file. Free, works on your phone, no account, and nothing is uploaded.',
    how: 'How to take pages out of a PDF',
    steps: [
      'Choose a PDF. You see how many pages it has.',
      'Type the pages to keep, such as 1-3, 5.',
      'Take them out and save the new PDF.',
    ],
    questions: [
      {
        ask: 'Does my first PDF change?',
        answer: 'No. You get a new file, and the first one stays as it was.',
      },
      {
        ask: 'Can I delete a page from a PDF?',
        answer:
          'Yes. Type every page except the one you do not want. To drop page 3 of 5, type 1-2, 4-5.',
      },
    ],
  },
  'pdf-compress': {
    title: 'Compress PDF: Make a PDF Smaller to Send',
    description:
      'Make a scanned PDF smaller for email, WhatsApp or an online form. Text stays sharp and the file stays on your phone. No account needed.',
    how: 'How to make a PDF smaller',
    steps: [
      'Choose a PDF. You see its size.',
      'Choose good quality, or the smallest file.',
      'Check the new size and the sample, then save it.',
    ],
    questions: [
      {
        ask: 'Which PDFs get smaller?',
        answer:
          'Scans and PDFs with large photos. A PDF with only text is small already, and the tool tells you when it cannot help.',
      },
      {
        ask: 'Does the quality drop?',
        answer:
          'Photos and scanned pages lose some detail. Real text stays sharp. Choose good quality if people have to read small print.',
      },
    ],
  },
  'pdf-convert': {
    title: 'Image to PDF Free: Turn Photos and JPGs into PDF',
    description:
      'Turn photos of your NRC, certificates or notes into one PDF. Works with JPG and PNG. Free, no account, and nothing is uploaded.',
    how: 'How to turn photos into a PDF',
    steps: [
      'Choose one photo or several.',
      'Put them in the order you want. Each photo becomes a page.',
      'Make the PDF and save it.',
    ],
    questions: [
      {
        ask: 'How do I scan a document with my phone?',
        answer:
          'Put the paper on a dark table in good light. Hold the phone straight above it and take the photo. Then turn the photos into one PDF here.',
      },
      {
        ask: 'The PDF is too large to send. What can I do?',
        answer:
          'Make the photos smaller first with the Image Compress tool, then make the PDF again.',
      },
    ],
  },
  'image-compress': {
    title: 'Compress Image Free: Make a Photo Smaller in KB',
    description:
      'Make photos smaller for online forms, email and WhatsApp, and save data. Free, several photos at once, and they never leave your phone.',
    how: 'How to make a photo smaller',
    steps: [
      'Choose one photo or several.',
      'Choose the format and the quality. 80% suits most photos.',
      'Make them smaller. You see the size before and after.',
    ],
    questions: [
      {
        ask: 'How do I get a photo under 200 KB?',
        answer:
          'Choose JPEG and lower the quality a little at a time until the new size is small enough. If it is still too large, use the Image Resize tool to make it less wide.',
      },
      {
        ask: 'Does the photo change in other ways?',
        answer:
          'A photo wider or higher than 1920 pixels is made smaller to fit. That is still large enough for a full screen.',
      },
    ],
  },
  'image-resize': {
    title: 'Resize Image Free: Set Width and Height in Pixels',
    description:
      'Change a picture to the exact width and height in pixels that a form or website asks for. Free, no account, and it works on your phone.',
    how: 'How to change the size of a picture',
    steps: [
      'Choose one picture or several.',
      'Type the width, the height, or both, in pixels.',
      'Resize and save.',
    ],
    questions: [
      {
        ask: 'Will my picture look stretched?',
        answer:
          'No. Fill in one side and the other follows. Fill in both and you get exactly that size, with the edges that do not fit cut off.',
      },
      {
        ask: 'Does this make the file smaller too?',
        answer:
          'Usually, when you make the picture less wide. To control the size in KB, use the Image Compress tool.',
      },
    ],
  },
  'image-convert': {
    title: 'Convert Images Free: JPG, PNG and WebP',
    description:
      'Change a picture from PNG to JPG, JPG to PNG, or from WebP to a format that opens everywhere. Free, no account, and nothing is uploaded.',
    how: 'How to change the format of a picture',
    steps: [
      'Choose one picture or several.',
      'Choose JPEG, PNG or WebP.',
      'Convert and save.',
    ],
    questions: [
      {
        ask: 'Which format should I choose?',
        answer:
          'JPEG for photos and online forms, because it opens everywhere. PNG for logos and pictures with a clear background. WebP for websites.',
      },
      {
        ask: 'Is JPG the same as JPEG?',
        answer: 'Yes. They are two names for the same format.',
      },
    ],
  },
  'background-removal': {
    title: 'Remove Background from a Photo on Your Phone',
    description:
      'Cut the background out of a photo, or make it white for ID photos and products you sell. The photo stays on your phone. No account.',
    how: 'How to remove the background of a photo',
    steps: [
      'Choose a photo with one person or thing that stands out.',
      'Choose a clear background or a white one.',
      'Look at the large preview, then save the photo.',
    ],
    questions: [
      {
        ask: 'How much data does it use?',
        answer:
          'About 8 MB the first time, to download the remover to your phone. Your photos are not sent anywhere.',
      },
      {
        ask: 'Which photos work best?',
        answer:
          'One clear subject in good light, with a background of another color. Thin parts and loose hair can get lost, so check the preview.',
      },
    ],
  },
  'text-extractor': {
    title: 'Image to Text: Copy Text from a Photo or Scan',
    description:
      'Take a photo of a printed page and get text you can copy and edit. Works on your phone, and your photos stay on it. For printed English.',
    how: 'How to copy text from a photo',
    steps: [
      'Take a sharp photo, straight from above, in good light.',
      'Choose the photo here and start the reader.',
      'Correct the text, then copy it or save it.',
    ],
    questions: [
      {
        ask: 'Can it read handwriting?',
        answer: 'No. It reads printed text only.',
      },
      {
        ask: 'Can it read Bemba, Nyanja or Tonga?',
        answer:
          'It is made for English. Languages with the same letters come out too, with more mistakes, so check every line.',
      },
    ],
  },
  'qr-code': {
    title: 'QR Code Generator Free: Link, WhatsApp or Text',
    description:
      'Make a QR code for your WhatsApp number, website, Facebook page or till number. Free, no account, and it has no end date. Save it and print it.',
    how: 'How to make a QR code',
    steps: [
      'Choose a link or plain text.',
      'Type what the code should open or show.',
      'Save the picture, and scan it with another phone before you print it.',
    ],
    questions: [
      {
        ask: 'How do I make a QR code for WhatsApp?',
        answer:
          'Choose Link and type wa.me/ followed by your number with 260 in front and without the first 0, such as wa.me/260971234567. People who scan it can start a chat with you.',
      },
      {
        ask: 'Does the QR code stop working after some time?',
        answer:
          'No. The link or text is inside the picture, so it does not need Konza to work. It works for as long as your link does.',
      },
    ],
  },
};

/** Title and description of a tool's page, for search results. */
export function toolMetadata(id: string): Metadata {
  const { title, description } = guides[id];

  return { title, description };
}

/** Tools that people may find through a search. */
export const listedTools = tools.filter(({ status }) => status === 'ready');
