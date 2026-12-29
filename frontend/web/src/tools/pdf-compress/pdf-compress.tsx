'use client';

import { FileText } from 'lucide-react';
import { useCallback, useState } from 'react';

import { ChoicePicker } from '@/components/tools/choice-picker';
import { ErrorMessage } from '@/components/tools/error-message';
import { FilePicker } from '@/components/tools/file-picker';
import { PasswordForm } from '@/components/tools/password-form';
import { type PdfOutput, PdfResult } from '@/components/tools/pdf-result';
import { ToolPage } from '@/components/tools/tool-page';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatFileSize } from '@/lib/files';
import { PasswordNeeded } from '@/lib/pdf-load';

import { compressPdf, type Strength } from './compress-pdf';

// Not worth paying for less
const MIN_SAVING = 0.1;

/** The middle of a picture, one to one, to see how sharp it still is. */
function Sample({ blob }: { blob: Blob }) {
  const show = useCallback(
    (image: HTMLImageElement) => {
      const url = URL.createObjectURL(blob);

      image.src = url;

      return () => URL.revokeObjectURL(url);
    },
    [blob],
  );

  return (
    <figure className="space-y-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
      <img
        ref={show}
        alt="Part of a picture in the new PDF"
        className="pointer-events-none h-48 w-full rounded-xl bg-white object-none select-none"
      />
      <figcaption className="text-sm text-gray-600">
        Part of a picture in the new PDF, up close. Check that it is sharp
        enough.
      </figcaption>
    </figure>
  );
}

export function PDFCompress() {
  const [file, setFile] = useState<File | null>(null);
  /** Set once a locked file asks for its password. */
  const [password, setPassword] = useState<string | undefined>();
  const [lock, setLock] = useState<'' | 'asked' | 'wrong'>('');
  const [strength, setStrength] = useState<Strength>('good');
  const [output, setOutput] = useState<
    (PdfOutput & { before: number; sample: Blob | null }) | null
  >(null);
  const [error, setError] = useState('');
  const [working, setWorking] = useState('');

  const reset = () => {
    setOutput(null);
    setError('');
  };

  const start = async (typed = password) => {
    if (!file) return;
    reset();
    setWorking('opening');
    try {
      const result = await compressPdf(
        file,
        strength,
        (done, total) => setWorking(`picture ${done} of ${total}`),
        typed,
      );

      setPassword(typed);
      setLock('');

      if (result.blob.size > file.size * (1 - MIN_SAVING)) {
        setError(
          strength === 'good'
            ? 'This PDF did not get much smaller. Try Smallest.'
            : 'This PDF cannot get much smaller. It has few large pictures, or they are small already.',
        );
      } else {
        setOutput({
          ...result,
          before: file.size,
          name: file.name.replace(/(\.pdf)?$/i, '_small.pdf'),
        });
      }
    } catch (reason) {
      if (reason instanceof PasswordNeeded) {
        setLock(reason.isWrong ? 'wrong' : 'asked');
      } else {
        setError(`Could not read ${file.name}. It may be damaged.`);
      }
    }
    setWorking('');
  };

  return (
    <ToolPage id="pdf-compress">
      <FilePicker
        accept={{ 'application/pdf': ['.pdf'] }}
        disabled={working !== ''}
        icon={FileText}
        label="Choose a PDF"
        multiple={false}
        chosen={file?.name}
        text={
          file
            ? `${formatFileSize(file.size)}. Tap to change`
            : 'Tap to choose a PDF'
        }
        onChoose={([chosen]) => {
          reset();
          setFile(chosen);
          setPassword(undefined);
          setLock('');
        }}
      />
      <Card className="space-y-4 rounded-2xl p-4">
        <fieldset disabled={working !== ''}>
          <ChoicePicker
            legend="Pictures in the PDF"
            name="strength"
            options={[
              { value: 'good', label: 'Good quality' },
              { value: 'small', label: 'Smallest' },
            ]}
            value={strength}
            onChange={(value) => {
              reset();
              setStrength(value);
            }}
          />
        </fieldset>
        <p className="text-sm text-gray-600">
          Best for scans and PDFs with photos. Text stays sharp, unless it is
          part of a photo.
        </p>
        <Button
          className="w-full"
          isDisabled={!file || working !== ''}
          onClick={() => void start()}
        >
          {working ? <Working>{working}</Working> : 'Make smaller'}
        </Button>
      </Card>
      {file && lock && (
        <PasswordForm
          isDisabled={working !== ''}
          isWrong={lock === 'wrong'}
          name={file.name}
          note="The smaller PDF gets the same password."
          onSubmit={(typed) => void start(typed)}
        />
      )}
      {error && <ErrorMessage>{error}</ErrorMessage>}
      {output && (
        <PdfResult output={output}>
          <p className="font-semibold text-accent">
            {Math.round((1 - output.blob.size / output.before) * 100)}% smaller.
            It was {formatFileSize(output.before)}.
          </p>
          {output.sample && <Sample blob={output.sample} />}
        </PdfResult>
      )}
    </ToolPage>
  );
}
