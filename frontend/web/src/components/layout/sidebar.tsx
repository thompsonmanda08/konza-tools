'use client';

import { X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { LogoMark } from '@/components/layout/logo';
import { Button } from '@/components/ui/button';
import { supportEmail } from '@/lib/contact';
import { cn } from '@/lib/utils';
import { categories, tools } from '@/tools/registry';

const groups = [
  { name: '', links: [{ name: 'All tools', href: '/' }] },
  ...categories.map(({ id, name }) => ({
    name,
    links: tools
      .filter((tool) => tool.category === id && tool.status === 'ready')
      .map((tool) => ({ name: tool.name, href: `/${tool.id}` })),
  })),
];

/** The menu, shown in a drawer. */
export function Sidebar({ onClose }: { onClose: () => void }) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col overflow-y-auto p-4">
      {/* The top row and each kind stay in view while the list scrolls */}
      <div className="sticky top-0 z-20 -mx-4 -mt-4 mb-2 flex h-16 shrink-0 items-center justify-between bg-white px-4">
        <Link
          className="group flex min-h-11 items-center gap-2 rounded-lg px-2 font-display text-2xl tracking-tight text-gray-900"
          href="/"
          onClick={onClose}
        >
          <LogoMark className="size-9" />
          Konza
        </Link>
        <Button
          aria-label="Close menu"
          className="min-w-11 px-0"
          variant="ghost"
          onClick={onClose}
        >
          <X />
        </Button>
      </div>

      <nav aria-label="Tools" className="space-y-4">
        {groups.map((group) => (
          <div key={group.name}>
            {group.name && (
              <h2 className="sticky top-16 z-10 -mx-4 bg-white px-8 py-2 text-sm font-semibold text-gray-900">
                {group.name}
              </h2>
            )}
            <div className="flex flex-col gap-1">
              {group.links.map((link) => {
                const current = link.href === pathname;

                return (
                  <Link
                    key={link.href}
                    aria-current={current ? 'page' : undefined}
                    className={cn(
                      'rounded-full px-4 py-3 font-medium text-gray-700 transition-colors hover:bg-gray-100 hover:text-gray-900 active:bg-gray-200',
                      current &&
                        'bg-gray-900 font-semibold text-white hover:bg-gray-700 hover:text-white',
                    )}
                    href={link.href}
                    onClick={onClose}
                  >
                    {link.name}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="mt-auto flex flex-col pt-6 text-sm text-gray-600">
        <Link
          className="px-4 py-3 hover:underline"
          href="/terms"
          onClick={onClose}
        >
          Terms of use
        </Link>
        <Link
          className="px-4 py-3 hover:underline"
          href="/privacy"
          onClick={onClose}
        >
          Privacy policy
        </Link>
        <a
          className="px-4 py-3 hover:underline"
          href={`mailto:${supportEmail}`}
        >
          {supportEmail}
        </a>
      </div>
    </div>
  );
}
