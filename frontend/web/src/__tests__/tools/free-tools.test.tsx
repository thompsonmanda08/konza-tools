import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { PaymentGate } from '@/components/payment/payment-gate';
import { DownloadButton } from '@/components/tools/download-button';
import { ToolPage } from '@/components/tools/tool-page';
import { savedReference, saveReference } from '@/lib/payments';
import { tools } from '@/tools/registry';

vi.mock('@/lib/files', () => ({ downloadBlob: vi.fn() }));

const free = [
  'image-compress',
  'image-convert',
  'image-resize',
  'pdf-convert',
  'pdf-merge',
  'pdf-sign',
  'pdf-split',
  'qr-code',
];
const paid = tools.map(({ id }) => id).filter((id) => !free.includes(id));

const open = (id: string) =>
  render(
    <ToolPage id={id}>
      <PaymentGate>
        <DownloadButton blob={new Blob()} name="a.pdf" />
      </PaymentGate>
    </ToolPage>,
  );

// Payments are on in every test here
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ amount: '5' })),
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it.each(free)(
  '%s is free and keeps a payment made for another tool',
  async (id) => {
    saveReference('konza-unused');
    open(id);

    expect(screen.getByText(/Free to use/)).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
    await userEvent.click(
      screen.getByRole('button', { name: 'Download a.pdf' }),
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(savedReference()).toBe('konza-unused');
  },
);

it.each(paid)('%s asks for payment', async (id) => {
  open(id);

  expect(screen.getByText(/You see the price/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Download a.pdf' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Download' }));
  expect(await screen.findByText('Pay K5 to download')).toBeInTheDocument();
});
