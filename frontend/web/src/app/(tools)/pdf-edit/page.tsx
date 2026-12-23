import { ToolGuide } from '@/components/tools/tool-guide';
import { PDFEdit } from '@/tools/pdf-edit/pdf-edit';
import { toolMetadata } from '@/tools/guides';

export const metadata = toolMetadata('pdf-edit');

export default function Page() {
  return (
    <>
      <PDFEdit />
      <ToolGuide id="pdf-edit" />
    </>
  );
}
