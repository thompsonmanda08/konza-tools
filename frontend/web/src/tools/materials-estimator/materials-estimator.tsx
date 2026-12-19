'use client';

import { type ChangeEvent, type FormEvent, useState } from 'react';

import { PaymentGate } from '@/components/payment/payment-gate';
import { ChoicePicker } from '@/components/tools/choice-picker';
import { DownloadButton } from '@/components/tools/download-button';
import { ErrorMessage } from '@/components/tools/error-message';
import { ResultHeading } from '@/components/tools/result-heading';
import { ToolPage } from '@/components/tools/tool-page';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FormProblem } from '@/lib/pdf-text';

import { drawList, WARNING } from './draw-list';
import {
  type BlockWidth,
  type Estimate,
  estimate,
  type EstimateForm,
  type Job,
  type Strength,
} from './estimate';

const jobs: { value: Job; label: string }[] = [
  { value: 'wall', label: 'Wall' },
  { value: 'concrete', label: 'Concrete' },
  { value: 'plaster', label: 'Plaster' },
];
const blocks: { value: BlockWidth; label: string }[] = [
  { value: '100', label: '4 inch' },
  { value: '150', label: '6 inch' },
  { value: '200', label: '8 inch' },
];
const strengths: { value: Strength; label: string }[] = [
  { value: '15', label: '15 MPa' },
  { value: '25', label: '25 MPa' },
  { value: '30', label: '30 MPa' },
];
const strengthUse: Record<Strength, string> = {
  '15': 'For house foundations without steel.',
  '25': 'For foundations with steel, house floors, steps and driveways.',
  '30': 'For beams and upper floors. An engineer must design these.',
};
const sides: { value: EstimateForm['sides']; label: string }[] = [
  { value: '1', label: 'One side' },
  { value: '2', label: 'Both sides' },
];

const emptyForm: EstimateForm = {
  job: 'wall',
  length: '',
  height: '',
  width: '',
  thickness: '',
  openings: '',
  block: '150',
  strength: '25',
  sides: '1',
};

type Output = { result: Estimate; pdf: Blob };

export function MaterialsEstimator() {
  const [form, setForm] = useState(emptyForm);
  const [output, setOutput] = useState<Output | null>(null);
  const [error, setError] = useState('');
  const [isWorking, setIsWorking] = useState(false);

  const change = (next: Partial<EstimateForm>) => {
    setForm((previous) => ({ ...previous, ...next }));
    setOutput(null);
    setError('');
  };
  const field = (
    key: 'length' | 'height' | 'width' | 'thickness' | 'openings',
  ) => ({
    autoComplete: 'off',
    inputMode: 'decimal' as const,
    name: key,
    value: form[key],
    onChange: (event: ChangeEvent<HTMLInputElement>) =>
      change({ [key]: event.target.value }),
  });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setOutput(null);
    setError('');
    setIsWorking(true);
    try {
      const result = estimate(form);

      setOutput({ result, pdf: await drawList(result) });
    } catch (reason) {
      setError(
        reason instanceof FormProblem
          ? reason.message
          : 'Could not make the list. Check your connection and try again.',
      );
    }
    setIsWorking(false);
  };

  return (
    <ToolPage id="materials-estimator">
      <Card className="p-4">
        <form onSubmit={handleSubmit}>
          <fieldset className="space-y-5" disabled={isWorking}>
            <ChoicePicker
              legend="What are you building?"
              name="job"
              options={jobs}
              value={form.job}
              onChange={(job) => change({ job })}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                required
                label="Length in m"
                placeholder="10"
                {...field('length')}
              />
              {form.job === 'concrete' ? (
                <Input
                  required
                  label="Width in m"
                  placeholder="3.5"
                  {...field('width')}
                />
              ) : (
                <Input
                  required
                  label="Height in m"
                  placeholder="2.4"
                  {...field('height')}
                />
              )}
            </div>
            {form.job === 'concrete' ? (
              <>
                <Input
                  required
                  label="Thickness in mm"
                  placeholder="100"
                  {...field('thickness')}
                />
                <div className="space-y-2">
                  <ChoicePicker
                    legend="Strength"
                    name="strength"
                    options={strengths}
                    value={form.strength}
                    onChange={(strength) => change({ strength })}
                  />
                  <p className="text-sm text-gray-600">
                    {strengthUse[form.strength]}
                  </p>
                </div>
              </>
            ) : (
              <Input
                label="Doors and windows in m²"
                placeholder="Leave empty if none"
                {...field('openings')}
              />
            )}
            {form.job === 'wall' && (
              <ChoicePicker
                legend="Block thickness"
                name="block"
                options={blocks}
                value={form.block}
                onChange={(block) => change({ block })}
              />
            )}
            {form.job === 'plaster' && (
              <ChoicePicker
                legend="Plaster on"
                name="sides"
                options={sides}
                value={form.sides}
                onChange={(value) => change({ sides: value })}
              />
            )}
            <Button className="w-full" type="submit">
              {isWorking ? <Working /> : 'Work out the materials'}
            </Button>
          </fieldset>
        </form>
      </Card>
      {error && <ErrorMessage>{error}</ErrorMessage>}
      {output && (
        <section aria-label="Result" className="space-y-3">
          <ResultHeading>Your list is ready</ResultHeading>
          <p className="font-semibold">{output.result.title}</p>
          <p className="text-sm text-gray-600">{output.result.basis}</p>
          <p className="font-medium">{WARNING}</p>
          <PaymentGate showsResult>
            {/* Behind payment, because the amounts are the whole result */}
            <Card className="animate-rise p-4">
              <dl className="divide-y">
                {output.result.materials.map(({ name, amount, note }) => (
                  <div
                    key={name}
                    className="flex justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <dt>{name}</dt>
                    <dd className="text-right">
                      <span className="font-bold tabular-nums">{amount}</span>
                      {note && (
                        <span className="block text-sm text-gray-600">
                          {note}
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </Card>
            <DownloadButton blob={output.pdf} name="materials.pdf" />
          </PaymentGate>
        </section>
      )}
    </ToolPage>
  );
}
