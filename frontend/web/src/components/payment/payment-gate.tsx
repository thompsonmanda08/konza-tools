'use client';

import { Download } from 'lucide-react';
import {
  type FormEvent,
  type PropsWithChildren,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import { ClaimPayment, FreeTool } from '@/components/payment/free-tool';
import { PaymentApproved } from '@/components/payment/payment-approved';
import { ErrorMessage } from '@/components/tools/error-message';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { supportEmail } from '@/lib/contact';
import {
  claimPayment,
  forgetReference,
  getPayment,
  getPrice,
  newReference,
  type Payment,
  PaymentRefused,
  paymentsOn,
  savedReference,
  saveReference,
  startPayment,
} from '@/lib/payments';

const CHECK_EVERY_MS = 5000;
const MAX_CHECKS = 36; // three minutes
const NOT_FOUND_CHECKS = 6; // the request may still be on its way

/**
 * Shows its children, normally download buttons, once the user has paid. In a
 * free tool it shows them at once.
 * Render it only when there is a result: each new result is a new use.
 *
 * `showsResult`: the result can be read inside the gate without a download, so
 * opening the gate already uses up the payment.
 */
export function PaymentGate({
  showsResult = false,
  children,
}: PropsWithChildren<{ showsResult?: boolean }>) {
  const isFree = useContext(FreeTool);

  return paymentsOn() && !isFree ? (
    <Gate showsResult={showsResult}>{children}</Gate>
  ) : (
    children
  );
}

/** Why a payment that went through cannot be used, or '' if it can. */
function whyNot(status: Payment['status']): string {
  if (status === 'used') {
    return 'Your last payment was already used for a download. Pay again to get this result.';
  }
  if (status === 'expired') {
    return 'Your last payment is more than 24 hours old, so it cannot be used. Pay again to get this result.';
  }

  return '';
}

function Gate({
  showsResult,
  children,
}: PropsWithChildren<{ showsResult: boolean }>) {
  const [reference, setReference] = useState(savedReference);
  const [stage, setStage] = useState<'form' | 'waiting' | 'slow' | 'paid'>(
    reference ? 'waiting' : 'form',
  );
  const [error, setError] = useState('');
  // Open at once when a payment is already on its way
  const [isOpen, setIsOpen] = useState(Boolean(reference));
  const isClaimed = useRef(false);

  useEffect(() => {
    if (stage !== 'waiting' || !reference) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let checks = 0;

    const check = async () => {
      const ask = showsResult ? claimPayment : getPayment;
      const { status } = await ask(reference).catch((): Payment => ({
        status: 'pending',
      }));

      if (stopped) return;
      checks += 1;
      if (status === 'paid') {
        isClaimed.current = showsResult;
        setStage('paid');
      } else if (whyNot(status)) {
        forgetReference();
        setError(whyNot(status));
        setStage('form');
      } else if (
        status === 'failed' ||
        (status === 'not_found' && checks >= NOT_FOUND_CHECKS)
      ) {
        forgetReference();
        setError('The payment did not go through. You can try again.');
        setStage('form');
      } else if (checks >= MAX_CHECKS) {
        setStage('slow');
      } else {
        timer = setTimeout(check, CHECK_EVERY_MS);
      }
    };

    void check();

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [stage, reference, showsResult]);

  if (stage === 'paid' && reference) {
    const claim = async () => {
      setError('');
      if (!isClaimed.current) {
        const payment = await claimPayment(reference).catch(() => null);

        if (payment?.status !== 'paid') {
          const reason = payment && whyNot(payment.status);

          if (reason) {
            forgetReference();
            setStage('form');
          }
          setError(
            reason ||
              'We could not reach Konza. Your payment is safe. Check your connection and try again.',
          );

          return false;
        }
        isClaimed.current = true;
      }
      // Another tab may have started a new payment since
      if (savedReference() === reference) forgetReference();

      return true;
    };

    return (
      <PaymentApproved reference={reference}>
        <ClaimPayment value={claim}>{children}</ClaimPayment>
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </PaymentApproved>
    );
  }

  const body =
    stage === 'form' ? (
      <PaymentForm
        error={error}
        onError={setError}
        onStarted={(started) => {
          setReference(started);
          setStage('waiting');
        }}
      />
    ) : (
      <div className="space-y-4">
        <div role="status">
          <p className="font-medium">
            {stage === 'waiting'
              ? 'Checking your payment...'
              : 'We have not seen your payment yet.'}
          </p>
          <p className="mt-1 text-sm text-gray-600">
            {stage === 'waiting'
              ? 'Approve the prompt on your phone with your PIN, then come back to this page.'
              : 'If you approved it, check again. Do not pay a second time.'}
          </p>
        </div>
        {stage === 'slow' && (
          <>
            <Button className="w-full" onClick={() => setStage('waiting')}>
              Check again
            </Button>
            <Button
              className="w-full"
              variant="outline"
              onClick={() => {
                forgetReference();
                setError('');
                setStage('form');
              }}
            >
              I did not approve it. Start again
            </Button>
            <p className="text-sm text-gray-600">
              Paid but stuck? Email{' '}
              <a className="underline" href={`mailto:${supportEmail}`}>
                {supportEmail}
              </a>{' '}
              with this reference:{' '}
              <span className="break-all font-mono">{reference}</span>
            </p>
          </>
        )}
      </div>
    );

  // The payment is taken in a sheet, so the result stays in view behind it.
  // Closing it keeps any payment that was started: checks go on.
  return (
    <>
      <Button className="w-full" end={Download} onClick={() => setIsOpen(true)}>
        Download
      </Button>
      {isOpen && (
        <Dialog title="Get your result" onClose={() => setIsOpen(false)}>
          {body}
        </Dialog>
      )}
    </>
  );
}

function PaymentForm({
  error,
  onError,
  onStarted,
}: {
  error: string;
  onError: (message: string) => void;
  onStarted: (reference: string) => void;
}) {
  const [price, setPrice] = useState<string | null>(null);
  const [priceTry, setPriceTry] = useState(0);
  const [priceFailed, setPriceFailed] = useState(false);
  const [phone, setPhone] = useState('');
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    let stopped = false;

    getPrice().then(
      (amount) => !stopped && setPrice(amount),
      () => !stopped && setPriceFailed(true),
    );

    return () => {
      stopped = true;
    };
  }, [priceTry]);

  const handlePay = async (event: FormEvent) => {
    event.preventDefault();
    if (!price) return;
    onError('');
    setIsSending(true);

    try {
      const reference = await newReference();

      // Saved first, so a payment is never lost if the page closes now
      saveReference(reference);
      await startPayment(reference, phone, price);
      onStarted(reference);
    } catch (reason) {
      forgetReference();
      onError(
        reason instanceof PaymentRefused
          ? reason.message
          : 'Your browser blocks storage, which payment needs. Turn off private browsing and try again.',
      );
      setIsSending(false);
      setPriceTry((tries) => tries + 1); // the price may be what changed
    }
  };

  if (priceFailed) {
    return (
      <div className="space-y-4">
        <p role="alert">Payment is not available right now.</p>
        <Button
          className="w-full"
          onClick={() => {
            setPriceFailed(false);
            setPriceTry((tries) => tries + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  return (
    <form className="space-y-4" onSubmit={handlePay}>
      <p className="font-medium">
        {price ? `Pay K${price} to download` : 'Getting the price...'}
      </p>
      <p className="text-sm text-gray-600">
        This pays for this result only. Download it within 24 hours.
      </p>
      <Input
        required
        autoComplete="tel"
        className="text-base"
        inputMode="tel"
        isDisabled={isSending}
        label="Mobile money number"
        name="phone"
        placeholder="0971234567"
        type="tel"
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
      />
      {error && <ErrorMessage>{error}</ErrorMessage>}
      <Button className="w-full" isDisabled={!price || isSending} type="submit">
        {isSending ? 'Sending the prompt...' : 'Pay with mobile money'}
      </Button>
      <p className="text-sm text-gray-600">
        You will get a prompt on your phone. We pass your number to Lipila, the
        payment company, and do not store it. By paying you accept the{' '}
        {/* New tab: leaving this page would lose the result */}
        <a className="underline" href="/terms" target="_blank">
          terms
        </a>{' '}
        and{' '}
        <a className="underline" href="/privacy" target="_blank">
          privacy policy
        </a>
        .
      </p>
    </form>
  );
}
