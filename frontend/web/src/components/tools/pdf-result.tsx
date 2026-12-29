import { ArrowLeft } from 'lucide-react';
import type { PropsWithChildren } from 'react';

import { PaymentGate } from '@/components/payment/payment-gate';
import { DownloadButton } from '@/components/tools/download-button';
import { NextTools } from '@/components/tools/next-tools';
import { ResultHeading } from '@/components/tools/result-heading';
import { Button } from '@/components/ui/button';
import { formatFileSize } from '@/lib/files';

export type PdfOutput = { blob: Blob; name: string; pages: number };

/**
 * A finished PDF: what it is, any details, payment and download, next tools.
 * `onBack`: the result took the place of the work, and this brings it back.
 */
export function PdfResult({
  output,
  onDownload,
  onBack,
  backLabel = 'Back to your files',
  children,
}: PropsWithChildren<{
  output: PdfOutput;
  onDownload?: () => void;
  onBack?: () => void;
  backLabel?: string;
}>) {
  return (
    <section aria-label="Result" className="space-y-3">
      <ResultHeading>Your PDF is ready</ResultHeading>
      <p className="text-gray-600">
        {output.pages} {output.pages === 1 ? 'page' : 'pages'},{' '}
        {formatFileSize(output.blob.size)}
      </p>
      {children}
      <PaymentGate>
        <DownloadButton
          blob={output.blob}
          name={output.name}
          onDownload={onDownload}
        />
      </PaymentGate>
      {onBack && (
        <Button className="w-full" variant="outline" onClick={onBack}>
          <ArrowLeft aria-hidden className="size-5" />
          {backLabel}
        </Button>
      )}
      <NextTools />
    </section>
  );
}
