/**
 * Every tool in the app. The home page, sidebar and tool finder all read this
 * list, so a tool is added or changed here once.
 *
 * `id` is also the tool's folder (src/tools/<id>) and its URL (/<id>).
 * Only `ready` tools are linked. A tool is `ready` when its Screen, Real
 * result, Download and Tests boxes are ticked in docs/TOOLS.md.
 */
export type ToolStatus = 'ready' | 'building' | 'planned';

export const categories = [
  { id: 'image', name: 'Image' },
  { id: 'pdf', name: 'PDF' },
  { id: 'documents', name: 'Documents' },
  { id: 'business', name: 'Business' },
] as const;

export type Tool = {
  id: string;
  name: string;
  description: string;
  category: (typeof categories)[number]['id'];
  status: ToolStatus;
  /** Never asks for payment, even when payments are on. */
  isFree?: boolean;
  /** Extra words people may type in the tool finder. */
  keywords: string[];
};

/** The tools that work today, of one kind or of all. Only these are linked. */
export const readyTools = (category?: Tool['category']) =>
  tools.filter(
    (tool) =>
      tool.status === 'ready' && (!category || tool.category === category),
  );

export const tools: Tool[] = [
  {
    id: 'invoice',
    name: 'Invoices & Receipts',
    description: 'Make an invoice, quotation or receipt as a PDF',
    category: 'business',
    status: 'ready',
    keywords: ['invoice', 'receipt', 'quotation', 'quote', 'bill'],
  },
  {
    id: 'materials-estimator',
    name: 'Building Materials Estimator',
    description: 'Work out blocks, cement and sand for a building job',
    category: 'business',
    status: 'building',
    keywords: ['cement', 'blocks', 'construction'],
  },
  {
    id: 'cv-builder',
    name: 'CV & Cover Letter',
    description: 'Make a CV or a cover letter as a PDF',
    category: 'documents',
    status: 'ready',
    keywords: ['cv', 'cover', 'letter', 'resume', 'job', 'application'],
  },
  {
    id: 'passport-photo',
    name: 'Passport & ID Photos',
    description: 'Crop a photo to size and lay it out for printing',
    category: 'documents',
    status: 'ready',
    keywords: ['visa', 'id', 'picture'],
  },
  {
    id: 'pdf-sign',
    name: 'PDF Sign',
    description: 'Draw your signature and put it on a PDF',
    category: 'pdf',
    status: 'ready',
    isFree: true,
    keywords: ['signature', 'sign', 'form', 'contract', 'stamp'],
  },
  {
    id: 'pdf-edit',
    name: 'PDF Editor',
    description: 'Fill in a PDF form, and delete or turn pages',
    category: 'pdf',
    status: 'ready',
    keywords: [
      'edit',
      'fill',
      'form',
      'text',
      'bold',
      'tick',
      'sign',
      'rotate',
      'delete',
    ],
  },
  {
    id: 'pdf-merge',
    name: 'PDF Merge',
    description: 'Combine several PDF files into one',
    category: 'pdf',
    status: 'ready',
    isFree: true,
    keywords: ['combine', 'join'],
  },
  {
    id: 'pdf-split',
    name: 'PDF Split',
    description: 'Take the pages you need out of a PDF',
    category: 'pdf',
    status: 'ready',
    isFree: true,
    keywords: ['extract', 'pages', 'separate'],
  },
  {
    id: 'pdf-compress',
    name: 'PDF Compress',
    description: 'Make a PDF smaller so it is easier to send',
    category: 'pdf',
    status: 'ready',
    keywords: ['smaller', 'reduce', 'size', 'scan', 'email'],
  },
  {
    id: 'pdf-convert',
    name: 'Images to PDF',
    description: 'Turn photos and scans into one PDF',
    category: 'pdf',
    status: 'ready',
    isFree: true,
    keywords: ['convert', 'photo', 'picture', 'scan', 'jpg'],
  },
  {
    id: 'image-compress',
    name: 'Image Compress',
    description: 'Make photos smaller for web, email and WhatsApp',
    category: 'image',
    status: 'ready',
    isFree: true,
    keywords: ['photo', 'picture', 'smaller', 'reduce', 'size', 'webp'],
  },
  {
    id: 'image-resize',
    name: 'Image Resize',
    description: 'Change the width and height of a picture',
    category: 'image',
    status: 'ready',
    isFree: true,
    keywords: ['photo', 'crop', 'dimensions'],
  },
  {
    id: 'image-convert',
    name: 'Image Convert',
    description: 'Switch a picture between JPEG, PNG and WebP',
    category: 'image',
    status: 'ready',
    isFree: true,
    keywords: ['photo', 'format', 'jpg'],
  },
  {
    id: 'background-removal',
    name: 'Background Removal',
    description: 'Cut the background out of a photo',
    category: 'image',
    status: 'ready',
    keywords: ['photo', 'transparent', 'remove', 'cut', 'white'],
  },
  {
    id: 'text-extractor',
    name: 'Text Extractor',
    description: 'Copy the text out of a scan or photo',
    category: 'documents',
    status: 'ready',
    keywords: ['ocr', 'scan', 'read', 'words', 'type'],
  },
  {
    id: 'qr-code',
    name: 'QR Code',
    description: 'Make a QR code for a link or text',
    category: 'business',
    status: 'ready',
    isFree: true,
    keywords: ['link', 'barcode', 'scan'],
  },
];

// "images" and "image" should match, whichever one the list has
const singular = (word: string) => word.replace(/s$/, '');

/** Tools matching any word of the question, best match first. */
export function findTools(question: string): Tool[] {
  const words = question.toLowerCase().match(/[a-z]{2,}/g) ?? [];

  return tools
    .map((tool) => {
      const terms = [
        ...tool.name.toLowerCase().split(/\W+/),
        ...tool.keywords,
      ].filter(Boolean);
      const score = words.filter((word) =>
        terms.some((term) => singular(word) === singular(term)),
      ).length;

      return { tool, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ tool }) => tool);
}
