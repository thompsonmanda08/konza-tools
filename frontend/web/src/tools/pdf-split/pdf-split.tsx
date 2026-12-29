'use client';

import { ArrowRight, FileText } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { ErrorMessage } from '@/components/tools/error-message';
import { FileGrid, ToolWorkspace } from '@/components/tools/file-grid';
import { FilePicker } from '@/components/tools/file-picker';
import { PasswordForm } from '@/components/tools/password-form';
import { type PdfOutput, PdfResult } from '@/components/tools/pdf-result';
import { PdfThumb } from '@/components/tools/pdf-thumb';
import { ToolPage } from '@/components/tools/tool-page';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatFileSize } from '@/lib/files';
import { PasswordNeeded } from '@/lib/pdf-load';

import { countPages, parsePages, takePages } from './split-pdf';

export function PDFSplit() {
  const [source, setSource] = useState<{
    file: File;
    pages: number;
    password?: string;
  } | null>(null);
  const [locked, setLocked] = useState<{ file: File; isWrong: boolean } | null>(
    null,
  );
  const [wanted, setWanted] = useState('');
  const [output, setOutput] = useState<PdfOutput | null>(null);
  const [error, setError] = useState('');
  const [isWorking, setIsWorking] = useState(false);

  const open = async (file: File, password?: string) => {
    setSource(null);
    setOutput(null);
    setError('');
    setIsWorking(true);
    try {
      setSource({ file, pages: await countPages(file, password), password });
      setLocked(null);
    } catch (reason) {
      if (reason instanceof PasswordNeeded) {
        setLocked({ file, isWrong: reason.isWrong });
      } else {
        setLocked(null);
        setError(`Could not read ${file.name}. It may be damaged.`);
      }
    }
    setIsWorking(false);
  };

  const handleSplit = async (event: FormEvent) => {
    event.preventDefault();
    if (!source) return;
    setOutput(null);
    setError('');

    const pages = parsePages(wanted, source.pages);

    if (!pages) {
      setError(
        `Write pages from 1 to ${source.pages}, such as 1-3, 5. Put a comma between them.`,
      );

      return;
    }
    setIsWorking(true);
    try {
      setOutput({
        blob: await takePages(source.file, pages, source.password),
        name: source.file.name.replace(/(\.pdf)?$/i, '_pages.pdf'),
        pages: pages.length,
      });
    } catch {
      setError('Could not take these pages out. Try fewer pages.');
    }
    setIsWorking(false);
  };

  const picker = (isSmall: boolean) => (
    <FilePicker
      accept={{ 'application/pdf': ['.pdf'] }}
      disabled={isWorking}
      icon={FileText}
      isSmall={isSmall}
      label="Choose a PDF"
      multiple={false}
      text={isSmall ? 'Choose another PDF' : 'Tap to choose a PDF'}
      onChoose={([file]) => {
        setWanted('');
        void open(file);
      }}
    />
  );

  if (output) {
    return (
      <ToolPage id="pdf-split">
        <PdfResult output={output} onBack={() => setOutput(null)} />
      </ToolPage>
    );
  }

  if (locked) {
    return (
      <ToolPage id="pdf-split">
        <PasswordForm
          isDisabled={isWorking}
          isWrong={locked.isWrong}
          name={locked.file.name}
          note="The new PDF gets the same password."
          skip="Choose another PDF"
          onSkip={() => setLocked(null)}
          onSubmit={(password) => void open(locked.file, password)}
        />
      </ToolPage>
    );
  }

  if (!source) {
    return (
      <ToolPage id="pdf-split">
        {picker(false)}
        {isWorking && (
          <p className="flex justify-center" role="status">
            <Working>opening</Working>
          </p>
        )}
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </ToolPage>
    );
  }

  return (
    <ToolPage isWide id="pdf-split">
      <ToolWorkspace
        panel={
          <form className="space-y-3" onSubmit={handleSplit}>
            <Input
              required
              autoComplete="off"
              className="text-base"
              isDisabled={isWorking}
              label="Pages to keep"
              name="pages"
              placeholder="1-3, 5"
              value={wanted}
              onChange={(event) => setWanted(event.target.value)}
            />
            {error && <ErrorMessage>{error}</ErrorMessage>}
            <Button
              className="w-full"
              end={ArrowRight}
              isDisabled={isWorking}
              type="submit"
            >
              {isWorking ? <Working /> : 'Take out these pages'}
            </Button>
          </form>
        }
      >
        {picker(true)}
        <FileGrid
          files={[
            {
              key: 0,
              file: source.file,
              details: `${source.pages} ${source.pages === 1 ? 'page' : 'pages'}, ${formatFileSize(source.file.size)}`,
              preview: (
                <PdfThumb
                  file={source.file}
                  password={source.password}
                  onRead={() => {}}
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
