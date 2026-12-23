'use client';

import { PdfWorkspace } from '@/components/pdf/pdf-workspace';
import { ToolPage } from '@/components/tools/tool-page';

export function PDFEdit() {
  return (
    <ToolPage id="pdf-edit">
      <PdfWorkspace canEdit save="Save PDF" suffix="_edited" />
    </ToolPage>
  );
}
