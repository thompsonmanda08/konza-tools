import type { Viewport } from 'next';

import { ToolGuide } from '@/components/tools/tool-guide';
import { PDFSign } from '@/tools/pdf-sign/pdf-sign';
import { toolMetadata } from '@/tools/guides';

export const metadata = toolMetadata('pdf-sign');

// Keeps the tools above the keyboard on Android
export const viewport: Viewport = { interactiveWidget: 'resizes-content' };

export default function Page() {
  return (
    <>
      <PDFSign />
      <ToolGuide id="pdf-sign" />
    </>
  );
}
