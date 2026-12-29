'use client';

import { Download } from 'lucide-react';
import { useContext, useState } from 'react';

import { ClaimPayment } from '@/components/payment/free-tool';
import { ShortName } from '@/components/tools/short-name';
import { Button } from '@/components/ui/button';
import { downloadBlob } from '@/lib/files';

/** Saves a result. The first download uses up the payment, if there was one. */
export function DownloadButton({
  blob,
  name,
  onDownload,
}: {
  blob: Blob;
  name: string;
  onDownload?: () => void;
}) {
  const claim = useContext(ClaimPayment);
  const [isClaiming, setIsClaiming] = useState(false);

  const handleClick = async () => {
    if (claim) {
      setIsClaiming(true);
      const isOurs = await claim();

      setIsClaiming(false);
      if (!isOurs) return;
    }
    downloadBlob(blob, name);
    onDownload?.();
  };

  return (
    <Button
      className="w-full min-w-0"
      end={Download}
      isDisabled={isClaiming}
      onClick={handleClick}
    >
      <span className="min-w-0 leading-tight">
        Download <ShortName>{name}</ShortName>
      </span>
    </Button>
  );
}

// Browsers drop downloads that start in the same moment
const DOWNLOAD_GAP_MS = 400;

/** Saves several results one after another, for one payment. */
export function DownloadAllButton({
  files,
}: {
  files: { blob: Blob; name: string }[];
}) {
  const claim = useContext(ClaimPayment);
  const [isSaving, setIsSaving] = useState(false);

  const handleClick = async () => {
    setIsSaving(true);
    if (claim && !(await claim())) {
      setIsSaving(false);

      return;
    }
    for (const [index, { blob, name }] of files.entries()) {
      if (index > 0) {
        await new Promise((done) => setTimeout(done, DOWNLOAD_GAP_MS));
      }
      downloadBlob(blob, name);
    }
    setIsSaving(false);
  };

  return (
    <Button
      className="w-full"
      end={Download}
      isDisabled={isSaving}
      onClick={handleClick}
    >
      Download all {files.length}
    </Button>
  );
}
