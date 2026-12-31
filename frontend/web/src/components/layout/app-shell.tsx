'use client';

import { ChevronDown, Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type PropsWithChildren, useId, useRef } from 'react';

import { LogoMark } from '@/components/layout/logo';
import { Sidebar } from '@/components/layout/sidebar';
import { ToolPicture } from '@/components/tools/tool-picture';
import { Button } from '@/components/ui/button';
import { supportEmail } from '@/lib/contact';
import { categories, readyTools } from '@/tools/registry';

// The jobs people come for most, as links of their own on a large screen.
// A tool that is not ready drops out instead of breaking every page.
const featuredIds = ['pdf-merge', 'pdf-compress', 'image-compress'];
const featured = readyTools().filter(({ id }) => featuredIds.includes(id));

export function AppShell({ children }: PropsWithChildren) {
  const menu = useRef<HTMLDialogElement>(null);
  const pathname = usePathname() ?? '';
  const closeMenu = () => menu.current?.close();
  const allTools = useRef<HTMLDivElement>(null);
  const allToolsId = useId();
  const closeAllTools = () => allTools.current?.hidePopover?.();

  return (
    <>
      {/* A native dialog keeps focus inside, closes on Escape and gives focus back */}
      <dialog
        ref={menu}
        aria-label="Menu"
        className="nav-drawer m-0 h-dvh max-h-none w-80 max-w-[85vw] bg-white"
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMenu();
        }}
      >
        <Sidebar onClose={closeMenu} />
      </dialog>

      <header className="sticky top-0 z-20 bg-background">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-4">
          <Link
            className="group mr-auto flex min-h-11 items-center gap-2 rounded-lg font-display text-[1.375rem] tracking-tight text-gray-900"
            href="/"
          >
            <LogoMark className="size-9" />
            Konza
          </Link>
          <nav aria-label="Main" className="hidden items-center md:flex">
            {featured.map(({ id, name }) => (
              <Link
                key={id}
                aria-current={pathname === `/${id}` ? 'page' : undefined}
                className="hidden min-h-11 items-center rounded-full px-4 font-semibold hover:bg-gray-100 aria-[current=page]:bg-gray-100 lg:flex"
                href={`/${id}`}
              >
                {name}
              </Link>
            ))}
            <button
              className="flex min-h-11 items-center gap-1 rounded-full px-4 font-semibold hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              popoverTarget={allToolsId}
              type="button"
            >
              All tools
              <ChevronDown aria-hidden className="size-4" />
            </button>
          </nav>
          <Button
            aria-label="Open menu"
            className="gap-2 bg-gray-100 px-4 md:hidden"
            variant="ghost"
            onClick={() => menu.current?.showModal()}
          >
            Menu
            <Menu aria-hidden />
          </Button>
        </div>
      </header>

      {/* A native popover closes on Escape and on a tap outside */}
      <div
        ref={allTools}
        aria-label="All tools"
        className="inset-x-0 top-18 bottom-auto mx-auto w-[min(72rem,calc(100%-2rem))] animate-rise rounded-4xl border-0 bg-white p-8 shadow-xl"
        id={allToolsId}
        popover="auto"
        role="region"
      >
        <div className="grid grid-cols-2 gap-8 lg:grid-cols-4">
          {categories.map(({ id, name }) => (
            <div key={id}>
              <h2 className="mb-2 px-2 text-sm font-medium text-gray-600">
                {name}
              </h2>
              <ul className="space-y-1">
                {readyTools(id).map((tool) => (
                  <li key={tool.id}>
                    <Link
                      aria-current={
                        pathname === `/${tool.id}` ? 'page' : undefined
                      }
                      className="group flex min-h-11 items-center gap-3 rounded-xl p-1.5 font-medium text-gray-900 hover:bg-gray-100 aria-[current=page]:bg-gray-100"
                      href={`/${tool.id}`}
                      onClick={closeAllTools}
                    >
                      <ToolPicture
                        className="w-10 shrink-0 rounded-lg p-0.5"
                        id={tool.id}
                      />
                      {tool.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <main>{children}</main>
      <footer className="mx-auto flex max-w-6xl flex-wrap gap-x-6 px-4 py-8 text-sm text-gray-600">
        <Link
          className="flex min-h-11 items-center hover:underline"
          href="/terms"
        >
          Terms of use
        </Link>
        <Link
          className="flex min-h-11 items-center hover:underline"
          href="/privacy"
        >
          Privacy policy
        </Link>
        <a
          className="flex min-h-11 items-center hover:underline"
          href={`mailto:${supportEmail}`}
        >
          {supportEmail}
        </a>
      </footer>
    </>
  );
}
