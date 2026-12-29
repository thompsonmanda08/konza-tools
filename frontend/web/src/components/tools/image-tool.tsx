'use client';

import { ArrowLeft, ArrowRight, ImageIcon } from 'lucide-react';
import { type PropsWithChildren, useEffect, useRef, useState } from 'react';

import { PaymentGate } from '@/components/payment/payment-gate';
import {
  DownloadAllButton,
  DownloadButton,
} from '@/components/tools/download-button';
import { ErrorMessage } from '@/components/tools/error-message';
import {
  FileGrid,
  ImageThumb,
  ToolWorkspace,
} from '@/components/tools/file-grid';
import { FilePicker } from '@/components/tools/file-picker';
import { NextTools } from '@/components/tools/next-tools';
import { type Result, ResultCard } from '@/components/tools/result-card';
import { ResultHeading } from '@/components/tools/result-heading';
import { ToolPage } from '@/components/tools/tool-page';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { formatFileSize } from '@/lib/files';

type Output = { name: string; blob: Blob };

/** The whole screen of a tool that changes photos one by one. */
export function ImageTool({
  id,
  action,
  isReady = true,
  showSaving = false,
  showPreview = false,
  advice = 'Try a JPEG or PNG copy.',
  process,
  children,
}: PropsWithChildren<{
  id: string;
  /** Text of the start button. */
  action: string;
  /** False while the settings are not complete. */
  isReady?: boolean;
  /** Show how much smaller each file became. */
  showSaving?: boolean;
  /** Show each result large, to judge it before paying. */
  showPreview?: boolean;
  /** What to do when a photo fails. */
  advice?: string;
  process: (file: File) => Promise<Output>;
}>) {
  const [files, setFiles] = useState<{ key: number; file: File }[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [isWorking, setIsWorking] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const urls = useRef<string[]>([]);
  const nextKey = useRef(0);

  const clearResults = () => {
    urls.current.forEach((url) => URL.revokeObjectURL(url));
    urls.current = [];
    setResults([]);
    setFailed([]);
    setIsDone(false);
  };

  // Free the images when the user leaves the page
  useEffect(
    () => () => urls.current.forEach((url) => URL.revokeObjectURL(url)),
    [],
  );

  const changeFiles = (next: typeof files) => {
    clearResults();
    setFiles(next);
  };

  const handleStart = async () => {
    clearResults();
    setIsWorking(true);

    // One at a time, because phones run out of memory on several large photos
    for (const { file } of files) {
      try {
        const output = await process(file);
        const url = URL.createObjectURL(output.blob);

        urls.current.push(url);
        setResults((previous) => [
          ...previous,
          { ...output, url, before: file.size },
        ]);
      } catch {
        setFailed((previous) => [...previous, file.name]);
      }
    }
    setIsWorking(false);
    setIsDone(true);
  };

  const picker = (
    <FilePicker
      accept={{ 'image/*': [] }}
      disabled={isWorking}
      icon={ImageIcon}
      isSmall={files.length > 0}
      label="Choose photos"
      text={files.length > 0 ? 'Add more photos' : 'Tap to choose photos'}
      onChoose={(chosen) =>
        changeFiles([
          ...files,
          ...chosen.map((file) => ({ key: nextKey.current++, file })),
        ])
      }
    />
  );

  if (isDone) {
    return (
      <ToolPage id={id}>
        <section aria-label="Result" className="space-y-3">
          {results.length > 0 && (
            <ResultHeading>
              {results.length === 1
                ? 'Your photo is ready'
                : `${results.length} photos are ready`}
            </ResultHeading>
          )}
          {failed.length > 0 && (
            <ErrorMessage>
              This browser could not process {failed.join(', ')}. {advice}
            </ErrorMessage>
          )}
          <ul aria-label="Results" className="space-y-3">
            {results.map((result) => (
              <li key={result.url}>
                <ResultCard
                  result={result}
                  showPreview={showPreview}
                  showSaving={showSaving}
                />
              </li>
            ))}
          </ul>
          {results.length > 0 && (
            <PaymentGate>
              {results.length === 1 ? (
                <DownloadButton
                  blob={results[0]!.blob}
                  name={results[0]!.name}
                />
              ) : (
                <DownloadAllButton files={results} />
              )}
            </PaymentGate>
          )}
          <Button className="w-full" variant="outline" onClick={clearResults}>
            <ArrowLeft aria-hidden className="size-5" />
            Back to your photos
          </Button>
          <NextTools />
        </section>
      </ToolPage>
    );
  }

  if (files.length === 0) {
    return <ToolPage id={id}>{picker}</ToolPage>;
  }

  return (
    <ToolPage isWide id={id}>
      <ToolWorkspace
        panel={
          <>
            <fieldset className="space-y-5" disabled={isWorking}>
              {children}
            </fieldset>
            <Button
              className="w-full"
              end={ArrowRight}
              isDisabled={!isReady || isWorking}
              onClick={handleStart}
            >
              {isWorking ? (
                <Working>
                  {results.length + failed.length} of {files.length}
                </Working>
              ) : (
                action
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
