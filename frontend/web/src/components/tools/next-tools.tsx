'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { ToolPicture } from '@/components/tools/tool-picture';
import { tools } from '@/tools/registry';

/** Other ready tools of the same kind, to do the next job with the result. */
export function NextTools() {
  const id = (usePathname() ?? '').split('/')[1];
  const current = tools.find((tool) => tool.id === id);
  const next = tools
    .filter(
      (tool) =>
        tool.status === 'ready' &&
        tool.id !== id &&
        tool.category === current?.category,
    )
    .slice(0, 6);

  if (next.length === 0) return null;

  return (
    <nav aria-labelledby="next-tools" className="animate-rise pt-2">
      <h3 className="mb-2 font-medium text-gray-900" id="next-tools">
        Continue with
      </h3>
      <ul className="grid gap-1 sm:grid-cols-2">
        {next.map((tool) => (
          <li key={tool.id}>
            <Link
              className="group -mx-2 flex min-h-12 items-center gap-3 rounded-xl p-2 transition-colors hover:bg-gray-100"
              href={`/${tool.id}`}
            >
              <ToolPicture className="w-10 shrink-0 rounded-lg" id={tool.id} />
              <span className="min-w-0 flex-1 text-sm font-medium">
                {tool.name}
              </span>
              <ChevronRight
                aria-hidden
                className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
              />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
