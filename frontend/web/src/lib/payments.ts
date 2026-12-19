import { useSyncExternalStore } from 'react';

// Lives in site.ts, so that server pages can use it too
export { paymentsOn } from '@/lib/site';

export type Payment = {
  status: 'paid' | 'pending' | 'failed' | 'not_found' | 'expired' | 'used';
  /** Time left to use a paid one. Payments made before the limit have none. */
  secondsLeft?: number;
};

/** No payment was started, so it is safe to try again. */
export class PaymentRefused extends Error {}

function request(path: string, body?: object): Promise<Response> {
  return fetch(`${process.env.NEXT_PUBLIC_API_URL}/payments${path}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(30_000),
    ...(body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
}

export async function getPrice(): Promise<string> {
  const response = await request('/price');

  if (!response.ok) throw new Error('No price');

  return (await response.json()).amount;
}

/**
 * Sends the prompt to the payer's phone. Throws PaymentRefused only when no
 * prompt was sent. A lost or unclear answer is not an error here, because the
 * prompt may have gone out: check the status instead.
 */
export async function startPayment(
  reference: string,
  phone: string,
  amount: string,
): Promise<void> {
  const response = await request('', { reference, phone, amount }).catch(
    () => null,
  );

  if (response && [400, 429, 503].includes(response.status)) {
    const answer = await response.json().catch(() => null);

    if (answer?.error) throw new PaymentRefused(answer.error);
  }
}

export async function getPayment(reference: string): Promise<Payment> {
  const response = await request(`/${reference}`);

  if (!response.ok) throw new Error('Could not check the payment');

  return response.json();
}

/** Uses up a payment, and answers like getPayment. Only "paid" means yes. */
export async function claimPayment(reference: string): Promise<Payment> {
  const response = await request(`/${reference}/claim`, {});

  if (!response.ok) throw new Error('Could not use the payment');

  return response.json();
}

/**
 * Asks the server for a reference. It holds the server's time, which starts the
 * 24 hours: a phone's own clock can be wrong, or changed to cheat.
 */
export async function newReference(): Promise<string> {
  const response = await request('/new').catch(() => null);

  if (!response?.ok) {
    throw new PaymentRefused(
      'We could not reach Konza. You have not paid. Check your connection and try again.',
    );
  }

  return (await response.json()).reference;
}

// The reference of a payment that has not been used for a download yet. It is
// kept on the device because approving a payment can make a phone drop the
// page. It is the only thing about a payment that is ever kept.
const KEY = 'konza-payment';
const listeners = new Set<() => void>();

export function savedReference(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // storage is blocked
  }
}

export function saveReference(reference: string): void {
  localStorage.setItem(KEY, reference);
  listeners.forEach((listener) => listener());
}

export function forgetReference(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // storage is blocked, so nothing was saved
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => void listeners.delete(listener);
}

export const useSavedReference = () =>
  useSyncExternalStore(subscribe, savedReference, () => null);
