'use client';

import { type LucideIcon, Plus } from 'lucide-react';
import { useState } from 'react';
import { useDropzone } from 'react-dropzone';

import { ErrorMessage } from '@/components/tools/error-message';
import { PhotoPreview } from '@/components/tools/photo-preview';
import { ShortName } from '@/components/tools/short-name';
import { cn } from '@/lib/utils';

/** The large box where the user chooses files. */
export function FilePicker({
  icon: Icon,
  label,
  text,
  chosen,
  photos = [],
  isSmall,
  accept,
  multiple = true,
  disabled,
  onChoose,
}: {
  icon: LucideIcon;
  /** What to choose, such as "Choose photos". */
  label: string;
  text: string;
  /** Name of the chosen file, for a tool that takes one. */
  chosen?: string;
  /** The chosen photos, to show in place of the icon. */
  photos?: File[];
  /** Takes less room, once the file is open and the work is below. */
  isSmall?: boolean;
  accept: Record<string, string[]>;
  multiple?: boolean;
  disabled?: boolean;
  onChoose: (files: File[]) => void;
}) {
  const [refused, setRefused] = useState('');
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept,
    multiple,
    disabled,
    onDrop: (files, rejections) => {
      if (
        rejections.some(({ errors }) => errors[0].code === 'too-many-files')
      ) {
        setRefused('Choose one file at a time.');
      } else if (rejections.length > 0) {
        const names = rejections.map(({ file }) => file.name).join(', ');

        setRefused(`This tool cannot use ${names}. ${label} instead.`);
      } else {
        setRefused('');
      }
      if (files.length > 0) onChoose(files);
    },
  });

  return (
    <div className="space-y-3">
      <div
        {...getRootProps({
          role: 'button',
          'aria-disabled': disabled,
          className: cn(
            'group cursor-pointer grid grid-cols-1 justify-items-center gap-4 rounded-4xl bg-field-cyan px-4 py-8 transition-[background-color,transform] duration-200 outline-none focus-visible:ring-3 focus-visible:ring-accent focus-visible:ring-offset-2 active:scale-[0.99]',
            isSmall && 'py-3',
            isDragActive && 'bg-field-amber',
            disabled && 'pointer-events-none opacity-60',
          ),
        })}
      >
        <input {...getInputProps({ 'aria-label': label })} />
        {photos.length > 0 ? (
          <PhotoPreview icon={Icon} photos={photos} />
        ) : isSmall ? null : (
          <Icon
            aria-hidden
            className={cn(
              'size-10 text-accent transition-transform duration-300 ease-out-strong group-hover:-translate-y-1',
              isDragActive && '-translate-y-1 scale-110',
            )}
          />
        )}
        <p className="flex min-h-14 max-w-full items-center gap-4 rounded-4xl bg-gray-900 py-1.5 pr-1.5 pl-6 font-semibold text-white">
          <span className="min-w-0 leading-tight">
            {text} {chosen && <ShortName>{chosen}</ShortName>}
          </span>
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-gray-900">
            <Plus aria-hidden className="size-5" />
          </span>
        </p>
      </div>
      {refused && <ErrorMessage>{refused}</ErrorMessage>}
    </div>
  );
}
