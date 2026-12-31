import type { Viewport } from 'next';

import { ToolGuide } from '@/components/tools/tool-guide';
import { PDFEdit } from '@/tools/pdf-edit/pdf-edit';
import { toolMetadata } from '@/tools/guides';

export const metadata = toolMetadata('pdf-edit');

// Keeps the tools above the keyboard on Android
export const viewport: Viewport = { interactiveWidget: 'resizes-content' };

export default function Page() {
  return (
    <>
      <PDFEdit />
      <ToolGuide id="pdf-edit" />
    </>
  );
}
