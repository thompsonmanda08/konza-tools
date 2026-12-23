'use client';

import { ArrowRight } from 'lucide-react';
import { type PropsWithChildren, type ReactNode, useState } from 'react';

import { Button } from '@/components/ui/button';
import { paymentsOn } from '@/lib/payments';
import { cn } from '@/lib/utils';

/** A sheet of paper with a title, and details under a line. */
function Paper({
  title,
  detail,
  className,
  children,
}: PropsWithChildren<{ title: string; detail: string; className?: string }>) {
  return (
    <div className={cn('w-full rounded-xl bg-white p-5 text-sm', className)}>
      <p className="font-display text-xl leading-tight">{title}</p>
      <p className="text-gray-600">{detail}</p>
      <div className="mt-4 grid grid-cols-[1fr_auto] gap-x-3 gap-y-2.5 border-t-2 border-gray-100 pt-3.5 tabular-nums">
        {children}
      </div>
    </div>
  );
}

function Row({ name, value }: { name: ReactNode; value: string }) {
  return (
    <>
      <span>{name}</span>
      <span className="text-right">{value}</span>
    </>
  );
}

function ShopPhoto() {
  return (
    <svg className="w-full rounded-xl" viewBox="0 0 400 300">
      <path className="fill-field-cyan" d="M0 0h400v300H0z" />
      <circle className="fill-field-amber" cx="300" cy="92" r="38" />
      <path className="fill-accent/50" d="M0 190q90-66 190-24t210-30v164H0z" />
      <path className="fill-accent" d="M0 236q120-34 400-8v72H0z" />
      <path className="fill-white" d="M70 136h150v112H70z" />
      <path className="fill-cyan" d="M58 136l18-34h138l18 34z" />
      <path
        className="fill-field-coral"
        d="M58 136h29v12q-14 12-29 0zM116 136h29v12q-14 12-29 0zM174 136h29v12q-14 12-29 0z"
      />
      <path className="fill-gray-900" d="M92 168h40v80H92z" />
      <path className="fill-field-amber" d="M150 168h52v38h-52z" />
      <path className="fill-gray-900" d="M318 250v-62h10v62z" />
      <circle className="fill-accent" cx="323" cy="176" r="32" />
    </svg>
  );
}

const jobs: {
  id: string;
  tab: string;
  action: string;
  field: string;
  picture: ReactNode;
  /** What was there before, for a job that changes a file. */
  before?: [string, string];
  after: [string, string];
}[] = [
  {
    id: 'invoice',
    tab: 'Invoice',
    action: 'Make an invoice',
    field: 'bg-cyan',
    picture: (
      <Paper
        className="-rotate-2"
        detail="For Mwansa Hardware"
        title="Invoice 014"
      >
        <Row name="Cement 50 kg, 20 bags" value="K 3,300" />
        <Row name="Building sand, 1 load" value="K 1,200" />
        <Row name="Delivery" value="K 360" />
      </Paper>
    ),
    after: ['K 4,860', 'added up for you'],
  },
  {
    id: 'image-compress',
    tab: 'Photo',
    action: 'Make a photo smaller',
    field: 'bg-coral',
    picture: <ShopPhoto />,
    before: ['3.4 MB', 'before'],
    after: ['412 KB', 'after'],
  },
  {
    id: 'pdf-merge',
    tab: 'PDF',
    action: 'Join PDF files',
    field: 'bg-violet',
    picture: (
      <div className="grid w-full grid-cols-3 text-sm">
        {[
          ['Letter', '2 pages', 'translate-x-2 translate-y-2 -rotate-5'],
          ['NRC copy', '1 page', 'z-1 bg-field-amber'],
          ['Results', '4 pages', '-translate-x-2 translate-y-2 rotate-5'],
        ].map(([name, pages, place]) => (
          <div
            key={name}
            className={cn('h-48 rounded-xl bg-white px-3 py-4', place)}
          >
            <p className="font-display text-base leading-tight">{name}</p>
            <p>{pages}</p>
            <div className="mt-3 h-1.5 rounded-full bg-gray-200" />
            <div className="mt-3 h-1.5 w-2/3 rounded-full bg-gray-200" />
          </div>
        ))}
      </div>
    ),
    after: ['1 PDF', '7 pages, in your order'],
  },
  {
    id: 'cv-builder',
    tab: 'CV',
    action: 'Write your CV',
    field: 'bg-aqua',
    picture: (
      <Paper
        className="rotate-2"
        detail="Accounts assistant, Ndola"
        title="Natasha Phiri"
      >
        <Row name="Bookkeeper, Kafubu Stores" value="2022 to now" />
        <Row name="Cashier, Town Centre Market" value="2019 to 2022" />
        <Row name="Diploma in Accounts" value="2019" />
      </Paper>
    ),
    after: ['1 page', 'ready to send or print'],
  },
];

function Fact({
  words: [big, small],
  className,
}: {
  words: [string, string];
  className: string;
}) {
  return (
    <p
      className={cn(
        'absolute rounded-xl px-3.5 py-2.5 text-sm leading-tight',
        className,
      )}
    >
      <span className="block font-display text-xl leading-tight">{big}</span>
      {small}
    </p>
  );
}

/** The top of the home page: one finished job shown large, and a way into it. */
export function JobStage() {
  const [job, setJob] = useState(jobs[0]);

  return (
    <section className="grid gap-4 pt-3 lg:grid-cols-[1fr_1.1fr] lg:grid-rows-2 lg:gap-x-14 lg:pt-8">
      <div className="lg:self-end">
        <h1 className="text-[2.5rem] leading-[1.08] font-medium lg:text-6xl">
          Paperwork, fixed on the spot.
        </h1>
        <p className="mt-3 text-gray-600 lg:text-lg">
          Invoices, CVs, PDFs and photos. Pick a job to see an
          example.{' '}
          {paymentsOn()
            ? 'Many tools are free. Pay only for the rest.'
            : 'Free for now.'}
        </p>
      </div>

      <div
        aria-label={`Example: ${job.action.toLowerCase()}`}
        className={cn(
          'relative grid h-86 place-items-center overflow-hidden rounded-4xl px-6 pt-5 pb-18 transition-colors duration-300 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-130 lg:p-10',
          job.field,
        )}
        role="img"
      >
        <div key={job.id} className="w-full max-w-sm animate-rise">
          {job.picture}
        </div>
        {job.before && (
          <Fact
            className="top-3.5 left-3.5 bg-white lg:top-8 lg:left-8"
            words={job.before}
          />
        )}
        <Fact
          className="right-3.5 bottom-3.5 bg-gray-900 text-white lg:right-8 lg:bottom-8"
          words={job.after}
        />
      </div>

      <div className="space-y-4 lg:self-start lg:pt-4">
        <div
          aria-label="Examples"
          className="flex flex-wrap gap-2"
          role="group"
        >
          {jobs.map((item) => (
            <button
              key={item.id}
              aria-pressed={item === job}
              className="min-h-11 rounded-full border-2 border-control bg-white px-3.5 font-semibold transition-colors hover:bg-gray-100 focus-visible:ring-3 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:outline-none aria-pressed:border-gray-900 aria-pressed:bg-gray-900 aria-pressed:text-white"
              type="button"
              onClick={() => setJob(item)}
            >
              {item.tab}
            </button>
          ))}
        </div>
        <Button
          className="w-full lg:w-auto"
          end={ArrowRight}
          href={`/${job.id}`}
        >
          {job.action}
        </Button>
      </div>
    </section>
  );
}
