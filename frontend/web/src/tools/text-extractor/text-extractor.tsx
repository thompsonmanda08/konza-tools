'use client';

import { ArrowLeft, ArrowRight, Copy, ImageIcon } from 'lucide-react';
import { useRef, useState } from 'react';

import { PaymentGate } from '@/components/payment/payment-gate';
import { DownloadButton } from '@/components/tools/download-button';
import { ErrorMessage } from '@/components/tools/error-message';
import {
  FileGrid,
  ImageThumb,
  ToolWorkspace,
} from '@/components/tools/file-grid';
import { FilePicker } from '@/components/tools/file-picker';
import { NextTools } from '@/components/tools/next-tools';
import { ResultHeading } from '@/components/tools/result-heading';
import { ToolPage } from '@/components/tools/tool-page';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { formatFileSize } from '@/lib/files';

import { type Progress, readText } from './read-text';

const HARD_TO_READ = 70;

type Output = { text: string; confidence: number };

/** What the user pays for: the text, to correct, copy or save. */
function TextResult({ original }: { original: string }) {
  const [text, setText] = useState(original);
  const [copied, setCopied] = useState('');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('Copied.');
    } catch {
      setCopied('Could not copy. Hold a finger on the text instead.');
    }
  };

  return (
    <div className="space-y-3">
      <Textarea
        label="You can correct it here"
        name="text"
        rows={12}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setCopied('');
        }}
      />
      <Button className="w-full gap-2" variant="outline" onClick={handleCopy}>
        <Copy aria-hidden className="size-5" />
        Copy the text
      </Button>
      <p className="text-center text-sm empty:hidden" role="status">
        {copied}
      </p>
      <DownloadButton
        blob={new Blob([text], { type: 'text/plain;charset=utf-8' })}
        name="text.txt"
      />
    </div>
  );
}

export function TextExtractor() {
  const [files, setFiles] = useState<{ key: number; file: File }[]>([]);
  const [output, setOutput] = useState<Output | null>(null);
  const [error, setError] = useState('');
  const [isWorking, setIsWorking] = useState(false);
  const [progress, setProgress] = useState<Progress>(null);
  const nextKey = useRef(0);

  const reset = () => {
    setOutput(null);
    setError('');
  };

  const changeFiles = (next: typeof files) => {
    reset();
    setFiles(next);
  };

  const handleStart = async () => {
    reset();
    setIsWorking(true);
    try {
      const { text, confidence, failed } = await readText(
        files.map(({ file }) => file),
        setProgress,
      );

      if (text) setOutput({ text, confidence });
      if (failed.length > 0) {
        setError(
          `No text found in ${failed.join(', ')}. Try a sharper photo, taken straight from above.`,
        );
      }
    } catch {
      setError(
        'Could not load the text reader. Check your connection and try again.',
      );
    }
    setIsWorking(false);
  };

  if (output) {
    return (
      <ToolPage id="text-extractor">
        <section aria-label="Result" className="space-y-3">
          <ResultHeading>Your text is ready</ResultHeading>
          {error && <ErrorMessage>{error}</ErrorMessage>}
          <p className="text-gray-600">
            {output.text.split(/\s+/).length} words. It starts with:
          </p>
          {/* Enough to judge the quality before paying */}
          <p className="line-clamp-3 font-medium wrap-anywhere">
            {output.text.slice(0, 80)}
            {output.text.length > 80 && '...'}
          </p>
          <p className="text-sm text-gray-600">
            Check it against your photo, above all the numbers. One digit can
            come out wrong.
          </p>
          {output.confidence < HARD_TO_READ && (
            <p className="text-sm font-medium text-amber-800">
              The photo is hard to read, so expect mistakes. A sharper photo in
              good light works better.
            </p>
          )}
          <PaymentGate showsResult>
            <TextResult original={output.text} />
          </PaymentGate>
          <Button className="w-full" variant="outline" onClick={reset}>
            <ArrowLeft aria-hidden className="size-5" />
            Back to your photos
          </Button>
          <NextTools />
        </section>
      </ToolPage>
    );
  }

  const picker = (
    <FilePicker
      accept={{ 'image/*': [] }}
      disabled={isWorking}
      icon={ImageIcon}
      isSmall={files.length > 0}
      label="Choose photos"
      text={
        files.length > 0 ? 'Add more photos' : 'Tap to choose photos of text'
      }
      onChoose={(chosen) =>
        changeFiles([
          ...files,
          ...chosen.map((file) => ({ key: nextKey.current++, file })),
        ])
      }
    />
  );

  if (files.length === 0) {
    return <ToolPage id="text-extractor">{picker}</ToolPage>;
  }

  return (
    <ToolPage isWide id="text-extractor">
      <ToolWorkspace
        panel={
          <>
            <p className="text-sm text-gray-600">
              For printed text in English. Other languages with the same letters
              work, with more mistakes. It cannot read handwriting.
            </p>
            <p className="text-sm text-gray-600">
              The first time, your phone downloads the reader: about 4.5 MB of
              data. Your photos stay on your phone.
            </p>
            {error && <ErrorMessage>{error}</ErrorMessage>}
            <Button
              className="w-full"
              end={ArrowRight}
              isDisabled={isWorking}
              onClick={handleStart}
            >
              {isWorking ? (
                <Working>
                  {progress
                    ? `${files.length > 1 ? `photo ${progress.photo} of ${files.length}, ` : ''}${progress.percent}%`
                    : 'loading the reader'}
                </Working>
              ) : (
                'Read the text'
              )}
            </Button>
          </>
        }
      >
        {picker}
        <FileGrid
          disabled={isWorking}
          files={files.map(({ key, file }) => ({
            key,
            file,
            details: formatFileSize(file.size),
            preview: <ImageThumb file={file} />,
          }))}
          label="Chosen photos"
          onRemove={(key) =>
            changeFiles(files.filter((one) => one.key !== key))
          }
        />
      </ToolWorkspace>
    </ToolPage>
  );
}
