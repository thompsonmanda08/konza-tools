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
