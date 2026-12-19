import {
  claimPayment,
  forgetReference,
  getPayment,
  getPrice,
  newReference,
  PaymentRefused,
  paymentsOn,
  savedReference,
  saveReference,
  startPayment,
} from '@/lib/payments';

const answer = (status: number, body: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );

beforeEach(() => vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example'));
afterEach(() => {
  vi.unstubAllEnvs();
  localStorage.clear();
});

it('is off without an API address', () => {
  expect(paymentsOn()).toBe(true);
  vi.stubEnv('NEXT_PUBLIC_API_URL', '');
  expect(paymentsOn()).toBe(false);
});

it('gets a reference from the server, or says that nothing was paid', async () => {
  answer(200, { reference: 'konza-1' });
  expect(await newReference()).toBe('konza-1');
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe(
    'https://api.example/payments/new',
  );
  answer(502, {});
  await expect(newReference()).rejects.toThrow(PaymentRefused);
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  await expect(newReference()).rejects.toThrow('You have not paid');
});

it('claims a payment', async () => {
  answer(200, { status: 'paid' });
  expect(await claimPayment('konza-1')).toEqual({ status: 'paid' });
  expect(fetch).toHaveBeenCalledWith(
    'https://api.example/payments/konza-1/claim',
    expect.objectContaining({ method: 'POST' }),
  );
  answer(502, { error: 'no' });
  await expect(claimPayment('konza-1')).rejects.toThrow();
});

it('reads the price and the status', async () => {
  answer(200, { amount: '5' });
  expect(await getPrice()).toBe('5');
  answer(200, { status: 'paid' });
  expect(await getPayment('konza-1')).toEqual({ status: 'paid' });
  expect(fetch).toHaveBeenCalledWith(
    'https://api.example/payments/konza-1',
    expect.anything(),
  );
});

it('does not take an error answer for a price or a status', async () => {
  answer(502, { error: 'no' });
  await expect(getPrice()).rejects.toThrow();
  await expect(getPayment('konza-1')).rejects.toThrow();
});

describe('startPayment', () => {
  const start = () => startPayment('konza-1', '0971234567', '5');

  it('sends the details', async () => {
    answer(200, { status: 'pending' });
    await start();
    const [url, options] = vi.mocked(fetch).mock.calls[0];

    expect(url).toBe('https://api.example/payments');
    expect(JSON.parse(options?.body as string)).toEqual({
      reference: 'konza-1',
      phone: '0971234567',
      amount: '5',
    });
  });

  it.each([400, 429, 503])('%i means no prompt was sent', async (status) => {
    answer(status, { error: 'Try again later.' });
    await expect(start()).rejects.toThrow(
      new PaymentRefused('Try again later.'),
    );
  });

  it('an unclear answer is not a refusal, because a prompt may be out', async () => {
    answer(502, { error: 'unclear' });
    await expect(start()).resolves.toBeUndefined();
    // A 503 from a proxy, not from our API
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>', { status: 503 })),
    );
    await expect(start()).resolves.toBeUndefined();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(start()).resolves.toBeUndefined();
  });
});

it('keeps only the reference, and copes with blocked storage', () => {
  saveReference('konza-1');
  expect({ ...localStorage }).toEqual({ 'konza-payment': 'konza-1' });
  expect(savedReference()).toBe('konza-1');
  forgetReference();
  expect(savedReference()).toBeNull();

  const blocked = () => {
    throw new Error('blocked');
  };

  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
  expect(savedReference()).toBeNull();
  expect(forgetReference).not.toThrow();
});
