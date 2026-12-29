'use client';

import { FileText } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { ErrorMessage } from '@/components/tools/error-message';
import { FilePicker } from '@/components/tools/file-picker';
import { PasswordForm } from '@/components/tools/password-form';
import { type PdfOutput, PdfResult } from '@/components/tools/pdf-result';
import { ToolPage } from '@/components/tools/tool-page';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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

  return (
    <ToolPage id="pdf-split">
      <FilePicker
        accept={{ 'application/pdf': ['.pdf'] }}
        disabled={isWorking}
        icon={FileText}
        label="Choose a PDF"
        multiple={false}
        chosen={(source?.file ?? locked?.file)?.name}
        text={
          source
            ? `Pages: ${source.pages}. Tap to change`
            : 'Tap to choose a PDF'
        }
        onChoose={([file]) => {
          setWanted('');
          void open(file);
        }}
      />
      {locked && (
        <PasswordForm
          isDisabled={isWorking}
          isWrong={locked.isWrong}
          name={locked.file.name}
          note="The new PDF gets the same password."
          onSubmit={(password) => void open(locked.file, password)}
        />
      )}
      {source && (
        <Card className="rounded-2xl p-4">
          <form className="space-y-4" onSubmit={handleSplit}>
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
            <Button className="w-full" isDisabled={isWorking} type="submit">
              {isWorking ? <Working /> : 'Take out these pages'}
            </Button>
          </form>
        </Card>
      )}
      {error && <ErrorMessage>{error}</ErrorMessage>}
      {output && <PdfResult output={output} />}
    </ToolPage>
  );
}
