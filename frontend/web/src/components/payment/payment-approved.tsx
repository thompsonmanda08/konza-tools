'use client';

import { ArrowRight, Check } from 'lucide-react';
import {
  type CSSProperties,
  type PropsWithChildren,
  useEffect,
  useRef,
} from 'react';

import { Button } from '@/components/ui/button';

/** Says that the payment came through, then leads to what it unlocked. */
export function PaymentApproved({
  reference,
  children,
}: PropsWithChildren<{ reference: string }>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const unlocked = useRef<HTMLDivElement>(null);

  useEffect(() => dialog.current?.showModal(), []);

  return (
    <>
      <dialog
        ref={dialog}
        aria-describedby="payment-approved-text"
        aria-labelledby="payment-approved"
        className="m-auto w-[calc(100%-2rem)] max-w-sm animate-rise rounded-4xl bg-white text-center text-gray-900 backdrop:bg-gray-900/55"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        // The payment form had the focus, and it is gone
        onClose={() => unlocked.current?.focus()}
      >
        <div className="p-6">
          <div className="mx-auto grid size-28 place-items-center rounded-full bg-field-cyan/50">
            <div className="grid size-22 place-items-center rounded-full bg-field-cyan">
              <span
                className="fix grid size-16 place-items-center rounded-full bg-cyan"
                style={{ '--from': 'scale(0.95)' } as CSSProperties}
              >
                <Check aria-hidden className="size-9" strokeWidth={3} />
              </span>
            </div>
          </div>
          <h2 className="mt-5 text-2xl font-medium" id="payment-approved">
            Payment approved
          </h2>
          <p className="mt-2 text-gray-600" id="payment-approved-text">
            Your result is unlocked. Save it before you close this page.
          </p>
          <dl className="mt-5 rounded-xl bg-gray-100 px-4 py-3 text-left text-sm">
            <dt className="text-gray-600">
              Payment reference, if you need help
            </dt>
            <dd className="mt-0.5 font-mono break-all">{reference}</dd>
          </dl>
          <Button
            className="mt-5 w-full"
            end={ArrowRight}
            onClick={() => dialog.current?.close()}
          >
            Continue
          </Button>
        </div>
      </dialog>
      <div ref={unlocked} className="space-y-3 outline-none" tabIndex={-1}>
        {children}
      </div>
    </>
  );
}
