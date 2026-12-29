'use client';

import { ArrowLeft, ArrowRight } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';

import { PaymentGate } from '@/components/payment/payment-gate';
import { ChoicePicker } from '@/components/tools/choice-picker';
import { DownloadButton } from '@/components/tools/download-button';
import { ErrorMessage } from '@/components/tools/error-message';
import { NextTools } from '@/components/tools/next-tools';
import { ResultHeading } from '@/components/tools/result-heading';
import { ToolPage } from '@/components/tools/tool-page';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { formatFileSize } from '@/lib/files';
import { FormProblem } from '@/lib/pdf-text';

import { type Holds, makeQr, qrName, readContent } from './make-qr';

const options: { value: Holds; label: string }[] = [
  { value: 'link', label: 'Link' },
  { value: 'text', label: 'Text' },
];

type Output = {
  holds: Holds;
  content: string;
  blob: Blob;
  size: number;
  url: string;
};

export function QrCode() {
  const [holds, setHolds] = useState<Holds>('link');
  const [typed, setTyped] = useState('');
  const [output, setOutput] = useState<Output | null>(null);
  const [error, setError] = useState('');
  const [isWorking, setIsWorking] = useState(false);

  useEffect(() => {
    if (output) return () => URL.revokeObjectURL(output.url);
  }, [output]);

  const reset = () => {
    setOutput(null);
    setError('');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    reset();
    setIsWorking(true);
    try {
      const content = readContent(holds, typed);
      const { blob, size } = await makeQr(content);

      setOutput({
        holds,
        content,
        blob,
        size,
        url: URL.createObjectURL(blob),
      });
    } catch (reason) {
      setError(
        reason instanceof FormProblem
          ? reason.message
          : 'Could not make the QR code. Check your connection and try again.',
      );
    }
    setIsWorking(false);
  };

  if (output) {
    return (
      <ToolPage id="qr-code">
        <section aria-label="Result" className="space-y-3">
          <ResultHeading>Your QR code is ready</ResultHeading>
          <p className="wrap-anywhere whitespace-pre-line">
            {output.holds === 'link' ? 'It opens' : 'It shows'}:{' '}
            <strong>{output.content}</strong>
          </p>
          <p className="text-sm text-gray-600">
            PNG picture, {output.size} × {output.size} pixels,{' '}
            {formatFileSize(output.blob.size)}
          </p>
          <PaymentGate showsResult>
            {/* Inside the gate: if this tool is paid again, the code is the result */}
            <Card className="animate-rise space-y-3 p-4 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
              <img
                alt="Your QR code"
                className="mx-auto w-full max-w-64"
                src={output.url}
              />
              <p className="text-sm text-gray-600">
                Scan it with another phone before you print it.
              </p>
            </Card>
            <DownloadButton blob={output.blob} name={qrName(output.content)} />
          </PaymentGate>
          <Button className="w-full" variant="outline" onClick={reset}>
            <ArrowLeft aria-hidden className="size-5" />
            Change the code
          </Button>
          <NextTools />
        </section>
      </ToolPage>
    );
  }

  return (
    <ToolPage id="qr-code">
      <Card className="p-4">
        <form onSubmit={handleSubmit}>
          <fieldset className="space-y-4" disabled={isWorking}>
            <ChoicePicker
              legend="What is the code for?"
              name="holds"
              options={options}
              value={holds}
              onChange={(value) => {
                setHolds(value);
                reset();
              }}
            />
            {holds === 'link' ? (
              <Input
                required
                autoCapitalize="none"
                autoComplete="off"
                inputMode="url"
                label="Your link"
                name="content"
                placeholder="wa.me/260971234567"
                value={typed}
                onChange={(event) => {
                  setTyped(event.target.value);
                  reset();
                }}
              />
            ) : (
              <Textarea
                required
                label="Your text"
                name="content"
                placeholder="Such as: till number 12345"
                value={typed}
                onChange={(event) => {
                  setTyped(event.target.value);
                  reset();
                }}
              />
            )}
            {error && <ErrorMessage>{error}</ErrorMessage>}
            <Button className="w-full" end={ArrowRight} type="submit">
              {isWorking ? <Working /> : 'Make the QR code'}
            </Button>
          </fieldset>
        </form>
      </Card>
    </ToolPage>
  );
}
