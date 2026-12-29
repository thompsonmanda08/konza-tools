'use client';

import { ArrowRight, ImageIcon } from 'lucide-react';
import { useRef, useState } from 'react';

import { ErrorMessage } from '@/components/tools/error-message';
import {
  FileGrid,
  ImageThumb,
  ToolWorkspace,
} from '@/components/tools/file-grid';
import { FilePicker } from '@/components/tools/file-picker';
import { type PdfOutput, PdfResult } from '@/components/tools/pdf-result';
import { ToolPage } from '@/components/tools/tool-page';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { formatFileSize } from '@/lib/files';

import { imagesToPdf } from './images-to-pdf';

export function PDFConvert() {
  const [files, setFiles] = useState<{ key: number; file: File }[]>([]);
  const nextKey = useRef(0);
  const [output, setOutput] = useState<PdfOutput | null>(null);
  const [error, setError] = useState('');
  const [isWorking, setIsWorking] = useState(false);

  const changeFiles = (next: typeof files) => {
    setFiles(next);
    setOutput(null);
    setError('');
  };

  const handleConvert = async () => {
    setOutput(null);
    setError('');
    setIsWorking(true);
    try {
      const { blob, pages, failed } = await imagesToPdf(
        files.map(({ file }) => file),
      );

      if (blob) setOutput({ blob, pages, name: 'images.pdf' });
      if (failed.length > 0) {
        setError(`Could not read, so left out: ${failed.join(', ')}`);
      }
    } catch {
      setError('Could not make the PDF. Try fewer images.');
    }
    setIsWorking(false);
  };

  const picker = (
    <FilePicker
      accept={{ 'image/*': [] }}
      disabled={isWorking}
      icon={ImageIcon}
      isSmall={files.length > 0}
      label="Choose images"
      text={files.length > 0 ? 'Add more images' : 'Tap to choose images'}
      onChoose={(chosen) =>
        changeFiles([
          ...files,
          ...chosen.map((file) => ({ key: nextKey.current++, file })),
        ])
      }
    />
  );

  if (output) {
    return (
      <ToolPage id="pdf-convert">
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <PdfResult output={output} onBack={() => setOutput(null)} />
      </ToolPage>
    );
  }

  if (files.length === 0) {
    return <ToolPage id="pdf-convert">{picker}</ToolPage>;
  }

  return (
    <ToolPage isWide id="pdf-convert">
      <ToolWorkspace
        panel={
          <>
            <p className="text-sm text-gray-600" role="status">
              {files.length} {files.length === 1 ? 'image' : 'images'}, one page
              each
            </p>
            <p className="hidden text-sm text-gray-600 lg:block">
              The pages follow this order. Drag an image, or use its arrows, to
              move it.
            </p>
            {error && <ErrorMessage>{error}</ErrorMessage>}
            <Button
              className="w-full"
              end={ArrowRight}
              isDisabled={isWorking}
              onClick={handleConvert}
            >
              {isWorking ? <Working /> : 'Make a PDF'}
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
          label="Chosen images, in page order"
          onMove={(from, to) => {
            const next = [...files];

            next.splice(to, 0, ...next.splice(from, 1));
            changeFiles(next);
          }}
          onRemove={(key) =>
            changeFiles(files.filter((one) => one.key !== key))
          }
        />
      </ToolWorkspace>
    </ToolPage>
  );
}
