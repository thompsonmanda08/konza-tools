import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties } from 'react';

import { ToolPicture } from '@/components/tools/tool-picture';
import type { Tool } from '@/tools/registry';

/** A tool that works today: a row on phones, a card with its picture on top on desktop. `order` staggers the entrance. */
export function ToolCard({ tool, order = 0 }: { tool: Tool; order?: number }) {
  return (
    <Link
      className="group -mx-2 flex animate-rise items-center gap-3.5 rounded-2xl p-2 transition-[background-color,transform] duration-200 hover:bg-gray-100 active:scale-[0.98] lg:mx-0 lg:h-full lg:flex-col lg:items-stretch lg:gap-0 lg:overflow-hidden lg:rounded-3xl lg:bg-gray-100 lg:p-0 lg:hover:bg-gray-200"
      href={`/${tool.id}`}
      style={{ animationDelay: `${order * 40}ms` } as CSSProperties}
    >
      <ToolPicture
        className="w-20 shrink-0 rounded-xl p-1 lg:w-full lg:rounded-none lg:px-6 lg:py-5"
        id={tool.id}
      />
      <div className="min-w-0 flex-1 lg:p-5">
        <h4 className="font-display text-lg leading-tight font-medium text-gray-900">
          {tool.name}
        </h4>
        <p className="mt-0.5 text-sm leading-snug text-gray-600">
          {tool.description}
        </p>
      </div>
      <ArrowRight
        aria-hidden
        className="mr-1 size-5 shrink-0 text-gray-900 transition-transform duration-200 group-hover:translate-x-1 lg:hidden"
      />
    </Link>
  );
}
