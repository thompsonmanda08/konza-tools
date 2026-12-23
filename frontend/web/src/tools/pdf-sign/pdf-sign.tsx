'use client';

import { PdfWorkspace } from '@/components/pdf/pdf-workspace';
import { ToolPage } from '@/components/tools/tool-page';

export function PDFSign() {
  return (
    <ToolPage id="pdf-sign">
      <PdfWorkspace save="Save signed PDF" suffix="_signed" />
    </ToolPage>
  );
}
