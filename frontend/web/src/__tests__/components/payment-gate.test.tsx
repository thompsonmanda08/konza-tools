import { act, fireEvent, render, screen } from '@testing-library/react';

import { PaymentGate } from '@/components/payment/payment-gate';
import { UnusedPayment } from '@/components/payment/unused-payment';
import {
  DownloadAllButton,
  DownloadButton,
} from '@/components/tools/download-button';
import { downloadBlob } from '@/lib/files';
import {
  claimPayment,
  getPayment,
  getPrice,
  newReference,
  PaymentRefused,
  savedReference,
  saveReference,
  startPayment,
} from '@/lib/payments';

vi.mock('@/lib/files', () => ({ downloadBlob: vi.fn() }));
vi.mock('@/lib/payments', async (original) => ({
  ...(await original<typeof import('@/lib/payments')>()),
  getPrice: vi.fn(),
  startPayment: vi.fn(),
  getPayment: vi.fn(),
  claimPayment: vi.fn(),
  newReference: vi.fn(),
}));

const wait = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const click = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await wait();
};
const downloadButton = () =>
  screen.queryByRole('button', { name: 'Download a.pdf' });

async function open() {
  render(
    <>
      <UnusedPayment />
      <PaymentGate>
        <DownloadButton blob={new Blob()} name="a.pdf" />
      </PaymentGate>
    </>,
  );
  await wait();
  // The payment form is in a sheet that the Download button opens
  if (!screen.queryByRole('dialog')) {
    const trigger = screen.queryByRole('button', { name: 'Download' });

    if (trigger) await click('Download');
  }
}

async function pay() {
  fireEvent.change(screen.getByLabelText(/Mobile money number/), {
    target: { value: '0971234567' },
  });
  await click('Pay with mobile money');
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example');
  vi.mocked(getPrice).mockReset().mockResolvedValue('5');
  vi.mocked(startPayment).mockReset().mockResolvedValue();
  vi.mocked(newReference).mockReset().mockResolvedValue('konza-new');
  vi.mocked(claimPayment).mockReset().mockResolvedValue({ status: 'paid' });
  vi.mocked(downloadBlob).mockReset();
  vi.mocked(getPayment).mockReset().mockResolvedValue({ status: 'pending' });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  localStorage.clear();
});

it('downloads are free when payments are off', async () => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', '');
  await open();
  expect(downloadButton()).toBeInTheDocument();
});

it('shows the price, takes the payment, then unlocks one use', async () => {
  await open();
  expect(screen.getByText('Pay K5 to download')).toBeInTheDocument();
  expect(downloadButton()).toBeNull();

  await pay();
  const reference = savedReference();

  expect(startPayment).toHaveBeenCalledWith(reference, '0971234567', '5');
  expect(screen.getByRole('status')).toHaveTextContent('Approve the prompt');
  expect(downloadButton()).toBeNull();

  vi.mocked(getPayment).mockResolvedValue({ status: 'paid' });
  await wait(5000);
  expect(getPayment).toHaveBeenLastCalledWith(reference);
  expect(savedReference()).toBe(reference);
  expect(claimPayment).not.toHaveBeenCalled();

  const dialog = screen.getByRole('dialog', { name: 'Payment approved' });

  expect(dialog).toHaveAttribute('open');
  expect(dialog).toHaveTextContent(reference!);
  await click('Continue');
  expect(dialog).not.toHaveAttribute('open');

  await click('Download a.pdf');
  expect(savedReference()).toBeNull();
  expect(claimPayment).toHaveBeenCalledWith(reference);
  expect(downloadBlob).toHaveBeenCalledTimes(1);
  // The same result can be saved again, with no second claim
  await click('Download a.pdf');
  expect(downloadBlob).toHaveBeenCalledTimes(2);
  expect(claimPayment).toHaveBeenCalledTimes(1);
});

it('finds a payment again after the page was closed', async () => {
  saveReference('konza-old');
  vi.mocked(getPayment).mockResolvedValue({ status: 'paid' });
  await open();
  expect(getPayment).toHaveBeenCalledWith('konza-old');
  expect(screen.getByRole('dialog')).toHaveAttribute('open');
  expect(downloadButton()).toBeInTheDocument();
  expect(startPayment).not.toHaveBeenCalled();
});

it('saves the reference before the prompt is sent', async () => {
  vi.mocked(startPayment).mockImplementation(async (reference) => {
    expect(savedReference()).toBe(reference);
  });
  await open();
  await pay();
  expect(startPayment).toHaveBeenCalled();
});

it('lets the user try again after a failed payment', async () => {
  vi.mocked(getPayment).mockResolvedValue({ status: 'failed' });
  await open();
  await pay();
  expect(screen.getByRole('alert')).toHaveTextContent('did not go through');
  expect(savedReference()).toBeNull();
  expect(downloadButton()).toBeNull();
});

it('shows why a payment was refused, and forgets it', async () => {
  vi.mocked(startPayment).mockRejectedValue(new PaymentRefused('Bad number.'));
  await open();
  await pay();
  expect(screen.getByRole('alert')).toHaveTextContent('Bad number.');
  expect(savedReference()).toBeNull();
  expect(getPrice).toHaveBeenCalledTimes(2);
});

it('does not charge when the reference cannot be saved', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  await open();
  await pay();
  expect(screen.getByRole('alert')).toHaveTextContent('blocks storage');
  expect(startPayment).not.toHaveBeenCalled();
});

it('waits for a payment that is not known yet, but not for ever', async () => {
  vi.mocked(getPayment).mockResolvedValue({ status: 'not_found' });
  await open();
  await pay();
  expect(screen.getByRole('status')).toBeInTheDocument();
  await wait(25_000);
  expect(screen.getByRole('alert')).toHaveTextContent('did not go through');
});

it('keeps a slow payment, and offers a new check or a new start', async () => {
  vi.mocked(getPayment).mockRejectedValue(new Error('offline'));
  await open();
  await pay();
  await wait(180_000);
  const reference = savedReference();

  expect(reference).not.toBeNull();
  expect(screen.getByText(reference!)).toBeInTheDocument();
  expect(
    screen.getByRole('link', { name: 'support@inter-webb.com' }),
  ).toBeInTheDocument();

  await click('Check again');
  expect(screen.getByRole('status')).toHaveTextContent('Checking');
  await wait(180_000);
  await click(/Start again/);
  expect(savedReference()).toBeNull();
  expect(screen.getByText('Pay K5 to download')).toBeInTheDocument();
});

it('can ask for the price again', async () => {
  vi.mocked(getPrice).mockRejectedValueOnce(new Error('offline'));
  await open();
  expect(screen.getByRole('alert')).toHaveTextContent('not available');
  await click('Try again');
  expect(screen.getByText('Pay K5 to download')).toBeInTheDocument();
});

it('stops checking when the page closes', async () => {
  saveReference('konza-old');
  const { unmount } = render(<PaymentGate>done</PaymentGate>);

  await wait();
  unmount();
  await wait(20_000);
  expect(getPayment).toHaveBeenCalledTimes(1);
});

it('does not charge when no reference can be had', async () => {
  vi.mocked(newReference).mockRejectedValue(
    new PaymentRefused('You have not paid.'),
  );
  await open();
  await pay();
  expect(screen.getByRole('alert')).toHaveTextContent('You have not paid.');
  expect(startPayment).not.toHaveBeenCalled();
});

it.each([
  ['used', /already used/],
  ['expired', /24 hours old.*Pay again/],
] as const)(
  'asks for a new payment when the old one is %s',
  async (status, why) => {
    saveReference('konza-old');
    vi.mocked(getPayment).mockResolvedValue({ status });
    await open();
    expect(screen.getByRole('alert')).toHaveTextContent(why);
    expect(screen.getByText('Pay K5 to download')).toBeInTheDocument();
    expect(downloadButton()).toBeNull();
    expect(savedReference()).toBeNull();
  },
);

it('gives no file when the payment was used in another tab', async () => {
  saveReference('konza-old');
  vi.mocked(getPayment).mockResolvedValue({ status: 'paid' });
  vi.mocked(claimPayment).mockResolvedValue({ status: 'used' });
  await open();
  await click('Download a.pdf');
  expect(downloadBlob).not.toHaveBeenCalled();
  expect(downloadButton()).toBeNull();
  expect(screen.getByRole('alert')).toHaveTextContent('already used');
});

it('keeps the payment when the claim gets no answer', async () => {
  saveReference('konza-old');
  vi.mocked(getPayment).mockResolvedValue({ status: 'paid' });
  vi.mocked(claimPayment).mockRejectedValueOnce(new Error('offline'));
  await open();
  await click('Download a.pdf');
  expect(downloadBlob).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent('Your payment is safe');
  expect(savedReference()).toBe('konza-old');

  await click('Download a.pdf');
  expect(downloadBlob).toHaveBeenCalled();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('claims before it shows a result that can be read without a download', async () => {
  saveReference('konza-old');
  render(<PaymentGate showsResult>the amounts</PaymentGate>);
  expect(screen.queryByText('the amounts')).toBeNull();
  await wait();
  expect(claimPayment).toHaveBeenCalledWith('konza-old');
  expect(screen.getByText('the amounts')).toBeInTheDocument();
});

describe('the notice about an earlier payment', () => {
  const notice = async (payment: Awaited<ReturnType<typeof getPayment>>) => {
    saveReference('konza-old');
    vi.mocked(getPayment).mockResolvedValue(payment);
    render(<UnusedPayment />);
    expect(screen.queryByRole('status')).toBeNull(); // says nothing unchecked
    await wait();
  };

  it.each([
    [86_000, '23 hours'],
    [3700, '1 hour,'],
    [125, '2 minutes'],
    [5, '1 minute,'],
  ])('%i seconds left reads as %s', async (secondsLeft, text) => {
    await notice({ status: 'paid', secondsLeft });
    expect(screen.getByRole('status')).toHaveTextContent(
      '1 paid download ready',
    );
    expect(screen.getByRole('status')).toHaveTextContent(`within ${text}`);
  });

  it('gives no limit for a payment without one', async () => {
    await notice({ status: 'paid' });
    expect(screen.getByRole('status')).not.toHaveTextContent('within');
  });

  it.each([
    ['pending', 'not approved yet'],
    ['not_found', 'could not confirm'],
    ['expired', 'has expired'],
  ] as const)('never calls a %s payment ready', async (status, text) => {
    await notice({ status });
    expect(screen.getByRole('status')).toHaveTextContent(text);
    expect(screen.getByRole('status')).not.toHaveTextContent('ready');
    expect(savedReference()).toBe('konza-old');
  });

  it.each(['failed', 'used'] as const)(
    'drops a %s payment without a word',
    async (status) => {
      await notice({ status });
      expect(screen.queryByRole('status')).toBeNull();
      expect(savedReference()).toBeNull();
    },
  );

  it('says so when it cannot check', async () => {
    saveReference('konza-old');
    vi.mocked(getPayment).mockRejectedValue(new Error('offline'));
    render(<UnusedPayment />);
    await wait();
    expect(screen.getByRole('status')).toHaveTextContent('could not confirm');
  });
});

it('saves several results for one payment', async () => {
  saveReference('konza-old');
  vi.mocked(getPayment).mockResolvedValue({ status: 'paid' });
  render(
    <PaymentGate>
      <DownloadAllButton
        files={[
          { blob: new Blob(), name: 'a.jpg' },
          { blob: new Blob(), name: 'b.jpg' },
        ]}
      />
    </PaymentGate>,
  );
  await wait();
  await click('Continue');
  await click('Download all 2');
  await wait(400);
  expect(claimPayment).toHaveBeenCalledTimes(1);
  expect(vi.mocked(downloadBlob).mock.calls.map(([, name]) => name)).toEqual([
    'a.jpg',
    'b.jpg',
  ]);
});
