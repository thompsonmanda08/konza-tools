'use client';

import { ArrowRight, FileText } from 'lucide-react';
import { useCallback, useState } from 'react';

import { ChoicePicker } from '@/components/tools/choice-picker';
import { ErrorMessage } from '@/components/tools/error-message';
import { FileGrid, ToolWorkspace } from '@/components/tools/file-grid';
import { FilePicker } from '@/components/tools/file-picker';
import { PasswordForm } from '@/components/tools/password-form';
import { type PdfOutput, PdfResult } from '@/components/tools/pdf-result';
import { PdfThumb } from '@/components/tools/pdf-thumb';
import { ToolPage } from '@/components/tools/tool-page';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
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

  const choose = (chosen: File | null) => {
    reset();
    setFile(chosen);
    setPassword(undefined);
    setLock('');
  };

  if (output) {
    return (
      <ToolPage id="pdf-compress">
        <PdfResult output={output} onBack={() => setOutput(null)}>
          <p className="font-semibold text-accent">
            {Math.round((1 - output.blob.size / output.before) * 100)}% smaller.
            It was {formatFileSize(output.before)}.
          </p>
          {output.sample && <Sample blob={output.sample} />}
        </PdfResult>
      </ToolPage>
    );
  }

  if (file && lock) {
    return (
      <ToolPage id="pdf-compress">
        <PasswordForm
          isDisabled={working !== ''}
          isWrong={lock === 'wrong'}
          name={file.name}
          note="The smaller PDF gets the same password."
          skip="Choose another PDF"
          onSkip={() => choose(null)}
          onSubmit={(typed) => void start(typed)}
        />
        {working && (
          <p className="flex justify-center" role="status">
            <Working>{working}</Working>
          </p>
        )}
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </ToolPage>
    );
  }

  const picker = (
    <FilePicker
      accept={{ 'application/pdf': ['.pdf'] }}
      disabled={working !== ''}
      icon={FileText}
      isSmall={Boolean(file)}
      label="Choose a PDF"
      multiple={false}
      text={file ? 'Choose another PDF' : 'Tap to choose a PDF'}
      onChoose={([chosen]) => choose(chosen)}
    />
  );

  if (!file) {
    return <ToolPage id="pdf-compress">{picker}</ToolPage>;
  }

  return (
    <ToolPage isWide id="pdf-compress">
      <ToolWorkspace
        panel={
          <>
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
              Best for scans and PDFs with photos. Text stays sharp, unless it
              is part of a photo.
            </p>
            {error && <ErrorMessage>{error}</ErrorMessage>}
            <Button
              className="w-full"
              end={ArrowRight}
              isDisabled={working !== ''}
              onClick={() => void start()}
            >
              {working ? <Working>{working}</Working> : 'Make smaller'}
            </Button>
          </>
        }
      >
        {picker}
        <FileGrid
          files={[
            {
              key: 0,
              file,
              details: formatFileSize(file.size),
              preview: (
                <PdfThumb
                  key={password ?? ''}
                  file={file}
                  password={password}
                  onRead={(result) =>
                    result === 'locked' && !password && setLock('asked')
                  }
                />
              ),
            },
          ]}
          label="Chosen file"
        />
      </ToolWorkspace>
    </ToolPage>
  );
}
