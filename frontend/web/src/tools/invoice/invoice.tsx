'use client';

import { ArrowLeft, Plus, X } from 'lucide-react';
import {
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { ChoicePicker } from '@/components/tools/choice-picker';
import { ErrorMessage } from '@/components/tools/error-message';
import { type PdfOutput, PdfResult } from '@/components/tools/pdf-result';
import { StepBar } from '@/components/tools/step-bar';
import { ToolPage } from '@/components/tools/tool-page';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { today } from '@/lib/dates';
import { FormProblem } from '@/lib/pdf-text';

import {
  type Business,
  checkInvoice,
  formatMoney,
  type InvoiceForm,
  type Item,
  type Kind,
  kinds,
  lineAmount,
} from './check-invoice';
import { drawInvoice } from './draw-invoice';
import {
  noBusiness,
  readBusiness,
  saveBusiness,
  savedBusiness,
} from './saved-business';

const options = (Object.keys(kinds) as Kind[]).map((value) => ({
  value,
  label: kinds[value].label,
}));

const emptyItem: Item = { description: '', quantity: '1', price: '' };

const emptyForm: InvoiceForm = {
  kind: 'invoice',
  business: noBusiness,
  customer: '',
  customerDetails: '',
  number: '',
  date: '',
  until: '',
  items: [emptyItem],
  note: '',
};

type StepId = 'business' | 'customer' | 'items';

const steps: StepId[] = ['business', 'customer', 'items'];

const stepNames: Record<StepId, string> = {
  business: 'Your business',
  customer: 'Customer',
  items: 'Items',
};

const never = () => () => {};
const nothing = () => '';

export function Invoice() {
  // Read after the page loads: the server knows neither of these
  const saved = useSyncExternalStore(never, savedBusiness, nothing);
  const currentDate = useSyncExternalStore(never, today, nothing);
  const [edits, setEdits] = useState<Partial<InvoiceForm>>({});
  const [remember, setRemember] = useState(true);
  const [output, setOutput] = useState<PdfOutput | null>(null);
  const [error, setError] = useState('');
  const [isWorking, setIsWorking] = useState(false);
  const [step, setStep] = useState<StepId>('business');
  const formRef = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const isFirstStep = useRef(true);
  const at = steps.indexOf(step);
  const next = steps[at + 1];

  // A new step is read out from its heading, and starts at the top
  useEffect(() => {
    if (isFirstStep.current) {
      isFirstStep.current = false;

      return;
    }
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start' });
  }, [step]);

  const form: InvoiceForm = {
    ...emptyForm,
    business: readBusiness(saved),
    date: currentDate,
    ...edits,
  };
  const { label, until } = kinds[form.kind];
  const amounts = form.items.map(lineAmount);
  const total = amounts.reduce<bigint>(
    (sum, amount) => sum + (amount ?? BigInt(0)),
    BigInt(0),
  );

  const change = (next: Partial<InvoiceForm>) => {
    setEdits((previous) => ({ ...previous, ...next }));
    setOutput(null);
    setError('');
  };
  const changeItem = (index: number, next: Partial<Item>) =>
    change({
      items: form.items.map((item, i) =>
        i === index ? { ...item, ...next } : item,
      ),
    });

  const field = (
    key: 'customer' | 'customerDetails' | 'number' | 'date' | 'until',
  ) => ({
    name: key,
    value: form[key],
    onChange: (event: ChangeEvent<HTMLInputElement>) =>
      change({ [key]: event.target.value }),
  });
  const businessField = (key: keyof Business) => ({
    name: `business-${key}`,
    value: form.business[key],
    onChange: (event: ChangeEvent<HTMLInputElement>) =>
      change({ business: { ...form.business, [key]: event.target.value } }),
  });

  const go = (to: StepId) => {
    setError('');
    setStep(to);
  };

  const isDone = (id: StepId): boolean =>
    ({
      business: form.business.name.trim() !== '',
      customer: form.customer.trim() !== '' && form.number.trim() !== '',
      items: form.items.some((item) => item.description.trim() !== ''),
    })[id];

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    // Enter in a box moves on, as the Next button does
    if (next) {
      if (formRef.current?.reportValidity() !== false) go(next);

      return;
    }
    setOutput(null);
    setError('');
    setIsWorking(true);
    try {
      const result = await drawInvoice(checkInvoice(form));
      const number = form.number.trim().replace(/[^\p{L}\p{N}]+/gu, '-');

      saveBusiness(remember ? form.business : null);
      setOutput({ ...result, name: `${form.kind}-${number}.pdf` });
    } catch (reason) {
      setError(
        reason instanceof FormProblem
          ? reason.message
          : 'Could not make the PDF. Check your connection and try again.',
      );
    }
    setIsWorking(false);
  };

  const body: Record<StepId, ReactNode> = {
    business: (
      <>
        <ChoicePicker
          legend="What do you need?"
          name="kind"
          options={options}
          value={form.kind}
          onChange={(kind) => change({ kind })}
        />
        {form.kind !== 'quotation' && (
          <p className="text-sm text-gray-600">
            This is not a tax invoice, so it has no VAT. If your business is
            registered for VAT, use ZRA Smart Invoice. Not sure? Ask ZRA.
          </p>
        )}
        <Input
          required
          autoComplete="organization"
          label="Business name"
          maxLength={80}
          {...businessField('name')}
        />
        <Input
          autoComplete="tel"
          inputMode="tel"
          label="Phone"
          maxLength={40}
          {...businessField('phone')}
        />
        <Input
          autoComplete="street-address"
          label="Address"
          maxLength={200}
          {...businessField('address')}
        />
        <Input
          autoComplete="off"
          inputMode="numeric"
          label="TPIN, if you have one"
          maxLength={20}
          {...businessField('tpin')}
        />
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            checked={remember}
            className="size-5 shrink-0 accent-accent"
            type="checkbox"
            onChange={(event) => setRemember(event.target.checked)}
          />
          Remember my business on this device, but not the phone number
        </label>
      </>
    ),
    customer: (
      <>
        <Input
          required
          autoComplete="off"
          label="Customer name"
          maxLength={80}
          {...field('customer')}
        />
        <Input
          autoComplete="off"
          label="Phone or address"
          maxLength={200}
          {...field('customerDetails')}
        />
        <Input
          required
          autoComplete="off"
          label={`${label} number`}
          maxLength={30}
          placeholder="001"
          {...field('number')}
        />
        <Input required label="Date" type="date" {...field('date')} />
        {until && <Input label={until} type="date" {...field('until')} />}
      </>
    ),
    items: (
      <>
        <ol className="divide-y">
          {form.items.map((item, index) => {
            const amount = amounts[index];
            const name = `item-${index + 1}`;

            return (
              <li
                key={index}
                aria-label={`Item ${index + 1}`}
                className="space-y-3 py-4 first:pt-0"
              >
                <div className="flex items-end gap-1">
                  <Input
                    required
                    autoComplete="off"
                    label={`Item ${index + 1}`}
                    maxLength={200}
                    name={`${name}-description`}
                    placeholder="What you sell or do"
                    value={item.description}
                    onChange={(event) =>
                      changeItem(index, { description: event.target.value })
                    }
                  />
                  {form.items.length > 1 && (
                    <Button
                      aria-label={`Remove item ${index + 1}`}
                      className="h-12 w-11 min-w-0 shrink-0 p-0"
                      variant="ghost"
                      onClick={() =>
                        change({
                          items: form.items.filter((_, i) => i !== index),
                        })
                      }
                    >
                      <X className="size-5" />
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    required
                    autoComplete="off"
                    inputMode="decimal"
                    label="Quantity"
                    name={`${name}-quantity`}
                    value={item.quantity}
                    onChange={(event) =>
                      changeItem(index, { quantity: event.target.value })
                    }
                  />
                  <Input
                    required
                    autoComplete="off"
                    inputMode="decimal"
                    label="Price each (K)"
                    name={`${name}-price`}
                    placeholder="0.00"
                    value={item.price}
                    onChange={(event) =>
                      changeItem(index, { price: event.target.value })
                    }
                  />
                </div>
                {amount !== null && (
                  <p className="text-right text-sm text-gray-600 tabular-nums">
                    {formatMoney(amount)}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
        <Button
          className="w-full gap-2"
          variant="outline"
          onClick={() => change({ items: [...form.items, emptyItem] })}
        >
          <Plus aria-hidden className="size-5" />
          Add an item
        </Button>
        <p className="flex flex-wrap justify-between gap-x-4 text-lg font-bold tabular-nums">
          <span>{kinds[form.kind].total}</span>
          <span>{formatMoney(total)}</span>
        </p>
        <Textarea
          label="Note"
          maxLength={600}
          name="note"
          placeholder={
            form.kind === 'receipt'
              ? 'Such as: paid in cash'
              : 'Such as: how to pay you'
          }
          value={form.note}
          onChange={(event) => change({ note: event.target.value })}
        />
      </>
    ),
  };

  if (output) {
    return (
      <ToolPage id="invoice">
        <PdfResult
          backLabel={`Change the ${label.toLowerCase()}`}
          output={output}
          onBack={() => setOutput(null)}
        />
      </ToolPage>
    );
  }

  return (
    <ToolPage id="invoice">
      <form ref={formRef} onSubmit={handleSubmit}>
        <fieldset className="space-y-4" disabled={isWorking}>
          <StepBar
            current={step}
            isDone={isDone}
            names={stepNames}
            steps={steps}
            onGo={go}
          />

          <Card className="space-y-5 rounded-4xl p-4 sm:p-6">
            <div className="space-y-1">
              <p className="text-sm text-gray-600">
                {at + 1} of {steps.length}
              </p>
              <h2
                ref={heading}
                className="scroll-mt-20 text-2xl leading-tight font-medium outline-none sm:text-3xl"
                tabIndex={-1}
              >
                {stepNames[step]}
              </h2>
            </div>

            <div key={step} className="animate-rise space-y-4">
              {body[step]}
            </div>
          </Card>

          {error && <ErrorMessage>{error}</ErrorMessage>}

          <div className="flex gap-2">
            {at > 0 && (
              <Button
                aria-label="Back"
                className="w-14 px-0"
                variant="outline"
                onClick={() => go(steps[at - 1])}
              >
                <ArrowLeft aria-hidden className="size-5" />
              </Button>
            )}
            <Button className="flex-1" type="submit">
              {next ? (
                `Next: ${stepNames[next]}`
              ) : isWorking ? (
                <Working />
              ) : (
                `Make the ${label.toLowerCase()}`
              )}
            </Button>
          </div>
        </fieldset>
      </form>
    </ToolPage>
  );
}
