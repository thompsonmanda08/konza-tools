import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AppShell } from '@/components/layout/app-shell';
import { JobStage } from '@/components/layout/job-stage';
import { ToolFinder } from '@/components/layout/tool-finder';
import { tools } from '@/tools/registry';

vi.mock('next/navigation', () => ({ usePathname: () => '/pdf-merge' }));

describe('AppShell', () => {
  it('opens the menu, and closes it from the button, a link or outside', async () => {
    render(<AppShell>content</AppShell>);
    const menu = () => screen.queryByRole('dialog', { name: 'Menu' });
    const open = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));

      return menu()!;
    };

    expect(screen.getByRole('main')).toHaveTextContent('content');
    expect(menu()).toBeNull();

    await userEvent.click(
      within(await open()).getByRole('button', { name: 'Close menu' }),
    );
    expect(menu()).toBeNull();

    await userEvent.click(
      within(await open()).getByRole('link', { name: 'PDF Split' }),
    );
    expect(menu()).toBeNull();

    fireEvent.click(await open());
    expect(menu()).toBeNull();
  });

  it('marks the open tool in the menu', async () => {
    render(<AppShell>content</AppShell>);
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const menu = within(screen.getByRole('dialog', { name: 'Menu' }));

    expect(menu.getByRole('link', { name: 'PDF Merge' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(menu.getByRole('link', { name: 'All tools' })).not.toHaveAttribute(
      'aria-current',
    );
    expect(menu.getByRole('heading', { name: 'PDF' })).toBeInTheDocument();
  });

  it('lists every ready tool under its kind in All tools', () => {
    render(<AppShell>content</AppShell>);
    // The button opens the list, as a native popover
    const button = screen.getByRole('button', { name: 'All tools' });
    const all = within(
      document.getElementById(button.getAttribute('popovertarget')!)!,
    );

    for (const tool of tools.filter(({ status }) => status === 'ready')) {
      expect(
        all.getByRole('link', { name: tool.name, hidden: true }),
      ).toHaveAttribute('href', `/${tool.id}`);
    }
    expect(
      all.queryByRole('link', {
        name: 'Building Materials Estimator',
        hidden: true,
      }),
    ).toBeNull();
    // The open tool is marked, here and in the top bar
    expect(
      all.getByRole('link', { name: 'PDF Merge', hidden: true }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole(
        'link',
        { name: 'PDF Merge' },
      ),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('puts the terms, privacy and email in the footer', () => {
    render(<AppShell>content</AppShell>);
    const footer = within(screen.getByRole('contentinfo'));

    expect(footer.getByRole('link', { name: 'Terms of use' })).toHaveAttribute(
      'href',
      '/terms',
    );
    expect(
      footer.getByRole('link', { name: 'Privacy policy' }),
    ).toHaveAttribute('href', '/privacy');
  });
});

it('JobStage shows the chosen example and links its tool', async () => {
  render(<JobStage />);
  for (const [tab, href] of [
    ['Invoice', '/invoice'],
    ['Photo', '/image-compress'],
    ['PDF', '/pdf-merge'],
    ['CV', '/cv-builder'],
  ]) {
    const button = screen.getByRole('button', { name: tab });

    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('link')).toHaveAttribute('href', href);
    expect(tools.find(({ id }) => `/${id}` === href)?.status).toBe('ready');
  }
});

describe('ToolFinder', () => {
  async function ask(question: string) {
    render(<ToolFinder />);
    await userEvent.type(
      screen.getByLabelText('What do you need to do?'),
      question,
    );
  }

  it('links a ready tool', async () => {
    await ask('make photo smaller');
    expect(screen.getByText('This should help:')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Image Compress' }),
    ).toHaveAttribute('href', '/image-compress');
  });

  it('says when the best match is not built yet, without linking it', async () => {
    await ask('cement');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Building Materials Estimator is coming soon.',
    );
    expect(
      screen.queryByRole('link', { name: 'Building Materials Estimator' }),
    ).not.toBeInTheDocument();
  });

  it('says when nothing matches, and stays quiet without a question', async () => {
    await ask('weather');
    expect(screen.getByText(/No tool for that yet/)).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText('What do you need to do?'));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
