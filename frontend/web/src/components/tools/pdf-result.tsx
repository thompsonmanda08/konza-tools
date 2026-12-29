import type { PropsWithChildren } from 'react';

import { PaymentGate } from '@/components/payment/payment-gate';
import { DownloadButton } from '@/components/tools/download-button';
import { NextTools } from '@/components/tools/next-tools';
import { ResultHeading } from '@/components/tools/result-heading';
import { formatFileSize } from '@/lib/files';

export type PdfOutput = { blob: Blob; name: string; pages: number };

/** A finished PDF: what it is, any details, payment and download, next tools. */
export function PdfResult({
  output,
  onDownload,
  children,
}: PropsWithChildren<{ output: PdfOutput; onDownload?: () => void }>) {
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
      <NextTools />
    </section>
  );
}
