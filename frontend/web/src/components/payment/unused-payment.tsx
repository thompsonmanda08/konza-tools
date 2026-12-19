'use client';

import { Clock, Download, type LucideIcon } from 'lucide-react';
import { type PropsWithChildren, useEffect, useState } from 'react';

import {
  forgetReference,
  getPayment,
  type Payment,
  savedReference,
  useSavedReference,
} from '@/lib/payments';

function timeLeft(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const [count, unit] = hours
    ? [hours, 'hour']
    : [Math.max(1, Math.floor(seconds / 60)), 'minute'];

  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/**
 * Tells someone who comes back with an unused payment that they need not pay
 * again. It asks the server first: a saved reference does not mean it was paid.
 */
export function UnusedPayment() {
  const saved = useSavedReference();
  // Only the one from before. The payment form speaks for a new one
  const [reference] = useState(savedReference);
  const [payment, setPayment] = useState<Payment | 'unknown' | null>(null);

  useEffect(() => {
    if (!reference) return;
    let stopped = false;

    getPayment(reference).then(
      (found) => {
        if (stopped) return;
        if (found.status === 'failed' || found.status === 'used') {
          // The gate may have moved on to a new payment
          if (savedReference() === reference) forgetReference();
        } else {
          setPayment(found);
        }
      },
      () => !stopped && setPayment('unknown'),
    );

    return () => {
      stopped = true;
    };
  }, [reference]);

  if (!payment || saved !== reference) return null;

  const { status, secondsLeft } =
    payment === 'unknown' ? { status: null, secondsLeft: 0 } : payment;

  if (status === 'paid') {
    return (
      <Notice count={1} icon={Download} title="1 paid download ready">
        Make your file and download it without paying again.
        {secondsLeft
          ? ` Use it within ${timeLeft(secondsLeft)}, in this browser.`
          : ' Use it in this browser.'}
      </Notice>
    );
  }
  if (status === 'expired') {
    return (
      <Notice icon={Clock} title="Your last payment has expired">
        It was not used within 24 hours. If you never got your file, make it
        again: we will show you the reference to send us.
      </Notice>
    );
  }

  return (
    <Notice icon={Clock} title="We are checking your last payment">
      {status === 'pending'
        ? 'It is not approved yet. If you see a prompt on your phone, approve it. '
        : 'We could not confirm it yet. '}
      Make your file, and we will check again before asking you to pay.
    </Notice>
  );
}

function Notice({
  icon: Icon,
  title,
  count,
  children,
}: PropsWithChildren<{ icon: LucideIcon; title: string; count?: number }>) {
  return (
    <div
      className="flex animate-rise items-start gap-4 rounded-2xl bg-field-cyan p-4 text-gray-900"
      role="status"
    >
      <span
        aria-hidden
        className="relative grid size-12 shrink-0 place-items-center rounded-xl bg-white text-accent"
      >
        <Icon className="size-6" />
        {count && (
          <span className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-gray-900 text-sm font-semibold text-white">
            {count}
          </span>
        )}
      </span>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-sm">{children}</p>
      </div>
    </div>
  );
}
