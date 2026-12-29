import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { PropsWithChildren } from 'react';

import { FreeTool } from '@/components/payment/free-tool';
import { UnusedPayment } from '@/components/payment/unused-payment';
import { ToolPicture } from '@/components/tools/tool-picture';
import { paymentsOn } from '@/lib/payments';
import { cn } from '@/lib/utils';
import { tools } from '@/tools/registry';

/**
 * Page frame every tool uses: back link, picture, name and description.
 * `isWide`: room for a grid of files and a side panel on a large screen.
 */
export function ToolPage({
  id,
  isWide,
  children,
}: PropsWithChildren<{ id: string; isWide?: boolean }>) {
  const tool = tools.find((item) => item.id === id);

  if (!tool) throw new Error(`Tool "${id}" is not in src/tools/registry.ts`);

  const priceNote = paymentsOn()
    ? 'You see the price before you pay.'
    : 'Free for now.';

  return (
    <div
      className={cn(
        'mx-auto max-w-2xl px-4 pt-2 pb-16 lg:pt-6',
        isWide && 'lg:max-w-6xl',
      )}
    >
      {/* Phone: arrow and name on one line. Wider: the picture joins in */}
      <div className="mb-4 grid grid-cols-[auto_1fr] items-center sm:mb-6 sm:gap-x-4">
        <Link
          className="group -ml-3 inline-flex size-11 items-center justify-center gap-2 rounded-full font-semibold text-gray-700 hover:bg-gray-100 hover:text-gray-900 sm:col-span-2 sm:mb-2 sm:w-auto sm:justify-self-start sm:px-3"
          href="/"
        >
          <ArrowLeft
            aria-hidden
            className="size-5 transition-transform group-hover:-translate-x-1"
          />
          <span className="sr-only sm:not-sr-only">All tools</span>
        </Link>
        <ToolPicture
          className="row-span-2 hidden w-32 animate-rise rounded-2xl p-2 sm:grid"
          id={id}
        />
        <h1 className="animate-rise text-xl leading-tight font-medium text-gray-900 sm:self-end sm:text-4xl">
          {tool.name}
        </h1>
        <p className="col-span-2 animate-rise text-sm leading-snug text-gray-600 sm:col-span-1 sm:mt-2 sm:self-start sm:text-base">
          {tool.description}. {tool.isFree ? 'Free to use.' : priceNote}
        </p>
      </div>
      <div className="space-y-5">
        {!tool.isFree && <UnusedPayment />}
        <FreeTool value={Boolean(tool.isFree)}>{children}</FreeTool>
      </div>
    </div>
  );
}
