import { ToolGuide } from '@/components/tools/tool-guide';
import { PDFSign } from '@/tools/pdf-sign/pdf-sign';
import { toolMetadata } from '@/tools/guides';

export const metadata = toolMetadata('pdf-sign');

export default function Page() {
  return (
    <>
      <PDFSign />
      <ToolGuide id="pdf-sign" />
    </>
  );
}
