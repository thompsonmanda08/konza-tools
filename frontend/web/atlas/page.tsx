/* The pictures and live parts of the Atlas. build.mjs puts each one under the heading of its name. */
import {
  ArrowLeft,
  ArrowRight,
  FileText,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import type { CSSProperties, PropsWithChildren, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import HomePage from '@/app/(tools)/page';
import { AppShell } from '@/components/layout/app-shell';
import { JobStage } from '@/components/layout/job-stage';
import { LogoMark, WorkingGear } from '@/components/layout/logo';
import { DownloadButton } from '@/components/tools/download-button';
import { ErrorMessage } from '@/components/tools/error-message';
import { FileGrid, ToolWorkspace } from '@/components/tools/file-grid';
import { FilePicker } from '@/components/tools/file-picker';
import { FormatPicker } from '@/components/tools/format-picker';
import { ResultCard } from '@/components/tools/result-card';
import { ResultHeading } from '@/components/tools/result-heading';
import { ToolCard } from '@/components/tools/tool-card';
import { ToolPage } from '@/components/tools/tool-page';
import { ToolPicture } from '@/components/tools/tool-picture';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ImageCompress } from '@/tools/image-compress/image-compress';
import { tools } from '@/tools/registry';

type Color = {
  name: string;
  group: string;
  usage: string;
  hex: string;
  worst?: { ground: string; ratio: number };
};

const ready = tools.filter((tool) => tool.status === 'ready');
const ignore = () => {};
const onInk = {
  '--mark-gap': 'var(--color-gray-900)',
  '--mark-wrench': '#fff',
} as CSSProperties;

/** Name and size are all the parts shown here read from a file. */
const file = (name: string, size: number) => ({ name, size }) as File;

const photo = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="1920" viewBox="0 0 48 64"><path fill="#b4ecff" d="M0 0h48v64H0z"/><circle cx="15" cy="22" r="6" fill="#ff856a"/><path fill="#0b1f4d" d="M0 50l16-18 11 12 7-8 14 14v14H0z"/></svg>',
)}`;

const result = (
  <ResultCard
    showSaving
    result={{
      name: 'WhatsApp Image 2026-12-18 at 14.05.33_compressed.jpg',
      url: photo,
      before: 2_779_305,
      blob: file('', 1_140_000),
    }}
  />
);

const pdfPreview = (
  <span className="grid aspect-[3/4] place-items-center rounded-xl bg-white">
    <FileText aria-hidden className="size-8 text-gray-400" />
  </span>
);

const fileGrid = (
  <FileGrid
    files={[
      file('Lease agreement.pdf', 412_000),
      file('Quotation_for_roofing_materials_December_2026.pdf', 96_500),
    ].map((one, key) => ({
      key,
      file: one,
      details: `${key + 3} pages`,
      preview: pdfPreview,
    }))}
    label="Chosen PDFs"
    onMove={ignore}
    onRemove={ignore}
  />
);

const Demo = ({ children }: PropsWithChildren) => (
  <div className="demo">{children}</div>
);

const Colors = ({ colors }: { colors: Color[] }) =>
  [...new Set(colors.map((color) => color.group))].map((group) => (
    <div key={group} className="colors">
      <h3>{group}</h3>
      <ul>
        {colors
          .filter((color) => color.group === group)
          .map(({ name, hex, usage, worst }) => (
            <li key={name}>
              <i style={{ background: hex }} />
              <div>
                <b>{name}</b> <span>{hex}</span>
                <p>{usage}</p>
                {worst && (
                  <p className="ratio">
                    {worst.ratio.toFixed(1)}:1 or more, lowest on {worst.ground}
                  </p>
                )}
              </div>
            </li>
          ))}
      </ul>
    </div>
  ));

const specimens = (colors: Color[]): Record<string, ReactNode> => ({
  Logo: (
    <div className="marks">
      <div className="group">
        <LogoMark />
      </div>
      <div
        className="group"
        style={{ ...onInk, background: 'var(--color-gray-900)' }}
      >
        <LogoMark />
      </div>
      <div className="name">
        <LogoMark />
        Konza
      </div>
      <div className="sizes">
        {[48, 32, 24, 16].map((size) => (
          <LogoMark key={size} style={{ width: size, height: size }} />
        ))}
      </div>
    </div>
  ),
  Color: <Colors colors={colors} />,
  Type: (
    <div className="type font-display">
      <p className="text-[2.5rem] leading-[1.08] lg:text-6xl">
        Paperwork, fixed on the spot.
      </p>
      <p className="text-3xl leading-tight lg:text-4xl">All tools</p>
      <p className="text-xl leading-tight sm:text-4xl">Image Compress</p>
      <p className="text-2xl leading-tight sm:text-3xl">Your photo is ready</p>
      <p className="text-xl">Documents</p>
      <p className="text-lg leading-tight">PDF Merge</p>
      <p className="body">Photos and PDFs, sorted on your device.</p>
      <p className="body text-sm text-gray-600">2.65 MB to 1.09 MB</p>
    </div>
  ),
  Motion: (
    <div className="motion">
      <div>
        <i className="animate-rise" />
        animate-rise
      </div>
      <div>
        <span>
          <i className="animate-shrink" style={{ width: '41%' }} />
        </span>
        animate-shrink
      </div>
      <div>
        <WorkingGear />
        animate-turn
      </div>
      <Button id="replay" variant="outline">
        Play again
      </Button>
    </div>
  ),
  'Tool pictures': (
    <ul className="pictures">
      {ready.map((tool) => (
        <li key={tool.id} className="group">
          <ToolPicture id={tool.id} />
          <b>{tool.name}</b>
        </li>
      ))}
    </ul>
  ),
  Button: (
    <Demo>
      <Button>Make smaller</Button>
      <Button end={ArrowRight}>Make an invoice</Button>
      <Button variant="outline">Start again</Button>
      <Button isDisabled>Make smaller</Button>
      <Button isDisabled>
        <Working>2 of 5</Working>
      </Button>
      <Button aria-label="Remove" className="min-w-11 px-0" variant="ghost">
        <X />
      </Button>
    </Demo>
  ),
  'File picker': (
    <Demo>
      <FilePicker
        accept={{ 'image/*': [] }}
        icon={ImageIcon}
        label="Choose photos"
        text="Tap to choose photos"
        onChoose={ignore}
      />
      <FilePicker
        accept={{ 'application/pdf': ['.pdf'] }}
        icon={FileText}
        label="Choose a PDF"
        chosen="Lease agreement for the shop in Kitwe, signed.pdf"
        text="Pages: 12. Tap to change"
        onChoose={ignore}
      />
    </Demo>
  ),
  Input: (
    <Demo>
      <Input label="Width in pixels" name="width" placeholder="800" />
      <Input
        isInvalid
        required
        defaultValue="1-99"
        errorText="This PDF has 12 pages."
        label="Pages to keep"
        name="pages"
      />
    </Demo>
  ),
  'Format picker': (
    <Demo>
      <FormatPicker value="jpeg" onChange={ignore} />
    </Demo>
  ),
  'File grid': <Demo>{fileGrid}</Demo>,
  'Error message': (
    <Demo>
      <ErrorMessage>
        Could not read Lease agreement.pdf. It may be damaged or locked with a
        password.
      </ErrorMessage>
    </Demo>
  ),
  'Result card': <Demo>{result}</Demo>,
  'Tool card': (
    <Demo>
      {ready.slice(0, 2).map((tool) => (
        <ToolCard key={tool.id} tool={tool} />
      ))}
    </Demo>
  ),
  'Job stage': (
    <div className="stage">
      <JobStage />
    </div>
  ),
  Screens: (
    <div className="phones">
      {[
        ['home', 'Home'],
        ['start', 'A tool at the start'],
        ['work', 'A tool with files chosen'],
        ['result', 'A tool when it is done'],
      ].map(([name, title]) => (
        <figure key={name}>
          <iframe loading="lazy" src={`${name}.html`} title={title} />
          <figcaption>{title}</figcaption>
        </figure>
      ))}
    </div>
  ),
});

const screens = {
  home: (
    <AppShell>
      <HomePage />
    </AppShell>
  ),
  start: (
    <AppShell>
      <ImageCompress />
    </AppShell>
  ),
  work: (
    <AppShell>
      <ToolPage isWide id="pdf-merge">
        <ToolWorkspace
          panel={
            <Button className="w-full" end={ArrowRight}>
              Join into one PDF
            </Button>
          }
        >
          {fileGrid}
        </ToolWorkspace>
      </ToolPage>
    </AppShell>
  ),
  result: (
    <AppShell>
      <ToolPage id="image-compress">
        <ResultHeading>Your photo is ready</ResultHeading>
        {result}
        <DownloadButton
          blob={file('', 0)}
          name="WhatsApp Image 2026-12-18 at 14.05.33_compressed.jpg"
        />
        <Button className="w-full" variant="outline">
          <ArrowLeft aria-hidden className="size-5" />
          Back to your photos
        </Button>
      </ToolPage>
    </AppShell>
  ),
};

/** ResultCard reads the size in pixels once the photo loads, which needs a browser. */
const toHtml = (parts: Record<string, ReactNode>) =>
  Object.fromEntries(
    Object.entries(parts).map(([name, part]) => [
      name,
      renderToStaticMarkup(part).replace(
        '<p class="text-gray-600"></p>',
        '<p class="text-gray-600">1440 × 1920 pixels</p>',
      ),
    ]),
  );

export const render = (colors: Color[]) => ({
  hero: renderToStaticMarkup(<LogoMark style={onInk} />),
  specimens: toHtml(specimens(colors)),
  screens: toHtml(screens),
});
