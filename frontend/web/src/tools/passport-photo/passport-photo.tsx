'use client';

import { ArrowLeft, ArrowRight, ImageIcon } from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';

import { PaymentGate } from '@/components/payment/payment-gate';
import { ChoicePicker } from '@/components/tools/choice-picker';
import { DownloadButton } from '@/components/tools/download-button';
import { ErrorMessage } from '@/components/tools/error-message';
import { ToolWorkspace } from '@/components/tools/file-grid';
import { FilePicker } from '@/components/tools/file-picker';
import { NextTools } from '@/components/tools/next-tools';
import { ResultHeading } from '@/components/tools/result-heading';
import { ToolPage } from '@/components/tools/tool-page';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { imageName } from '@/lib/images';

import {
  makePhotos,
  MAX_ZOOM,
  moveView,
  type Paper,
  readMm,
  type Size,
  toPixels,
  type View,
  visibleArea,
} from './make-photo';

type Choice = 'common' | 'square' | 'other';

const choices: { value: Choice; label: string }[] = [
  { value: 'common', label: '35 × 45' },
  { value: 'square', label: '51 × 51' },
  { value: 'other', label: 'Other' },
];
const common: Size = { width: 35, height: 45 };
const square: Size = { width: 50.8, height: 50.8 }; // 2 by 2 inches

const paperOptions: { value: Paper; label: string }[] = [
  { value: 'photo', label: '10 × 15 cm' },
  { value: 'a4', label: 'A4' },
];

const start: View = { zoom: 1, x: 0.5, y: 0.5 };
const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-0.02, 0],
  ArrowRight: [0.02, 0],
  ArrowUp: [0, -0.02],
  ArrowDown: [0, 0.02],
};

/** The head from hair to chin, as parts of the frame's height. */
const headFor = (choice: Choice) =>
  choice === 'square'
    ? { top: 0.09, height: 0.59 } // US visa: 25 to 35 of 51 mm, eyes 28 to 35 up
    : { top: 0.09, height: 0.73 }; // 31 to 36 of 45 mm

type Output = { photo: Blob; sheet: Blob; count: number };

export function PassportPhoto() {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [image, setImage] = useState<Size | null>(null);
  const [view, setView] = useState(start);
  const [choice, setChoice] = useState<Choice>('common');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [paper, setPaper] = useState<Paper>('photo');
  const [output, setOutput] = useState<Output | null>(null);
  const [error, setError] = useState('');
  const [isWorking, setIsWorking] = useState(false);
  const pointer = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (url) return () => URL.revokeObjectURL(url);
  }, [url]);

  const size =
    choice === 'other'
      ? readMm(width, height)
      : choice === 'square'
        ? square
        : common;
  const area = image && size && visibleArea(image, size, view);
  const isBlurry = area && area.width < toPixels(size!.width) * 0.6;
  const head = headFor(choice);

  const reset = () => {
    setOutput(null);
    setError('');
  };
  const move = (right: number, down: number) => {
    if (!image || !size || isWorking) return;
    setView((previous) => moveView(image, size, previous, right, down));
    reset();
  };
  const handleKey = (event: KeyboardEvent) => {
    const arrow = arrows[event.key];

    if (!arrow) return;
    event.preventDefault(); // the page would scroll
    move(...arrow);
  };

  const handleMake = async () => {
    reset();
    setIsWorking(true);
    try {
      setOutput(await makePhotos(file!, size!, view, paper));
    } catch {
      setError(
        'Could not make the photos. Check your connection, or try a JPEG copy.',
      );
    }
    setIsWorking(false);
  };

  const picker = (
    <FilePicker
      accept={{ 'image/*': [] }}
      disabled={isWorking}
      icon={ImageIcon}
      isSmall={Boolean(file)}
      label="Choose a photo"
      multiple={false}
      text={file ? 'Choose another photo' : 'Tap to choose a photo'}
      onChoose={([chosen]) => {
        reset();
        setFile(chosen);
        setImage(null);
        setView(start);
        setUrl(URL.createObjectURL(chosen));
      }}
    />
  );

  if (output && file && size) {
    return (
      <ToolPage id="passport-photo">
        <section aria-label="Result" className="space-y-3">
          <ResultHeading>Your photos are ready</ResultHeading>
          <ul className="list-disc space-y-1 pl-5 text-gray-600">
            <li>
              One photo to send online: JPEG, {toPixels(size.width)} ×{' '}
              {toPixels(size.height)} pixels
            </li>
            <li>
              A sheet to print: PDF, {output.count}{' '}
              {output.count === 1 ? 'photo' : 'photos'} on{' '}
              {paper === 'a4' ? 'A4' : '10 × 15 cm'}
            </li>
          </ul>
          <p className="text-sm text-gray-600">
            Print at 100% or &quot;actual size&quot;. With &quot;fit to
            page&quot; the photos get the wrong size.
          </p>
          <PaymentGate>
            <DownloadButton
              blob={output.photo}
              name={imageName(file.name, 'jpeg', '_id')}
            />
            <DownloadButton
              blob={output.sheet}
              name={imageName(file.name, 'pdf', '_sheet')}
            />
          </PaymentGate>
          <Button className="w-full" variant="outline" onClick={reset}>
            <ArrowLeft aria-hidden className="size-5" />
            Back to your photo
          </Button>
          <NextTools />
        </section>
      </ToolPage>
    );
  }

  if (!file) {
    return (
      <ToolPage id="passport-photo">
        {picker}
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </ToolPage>
    );
  }

  return (
    <ToolPage isWide id="passport-photo">
      <ToolWorkspace
        panel={
          <fieldset className="space-y-5" disabled={isWorking}>
            <ChoicePicker
              legend="Photo size in mm"
              name="size"
              options={choices}
              value={choice}
              onChange={(value) => {
                setChoice(value);
                reset();
              }}
            />
            {choice === 'other' && (
              <div className="grid grid-cols-2 gap-3">
                <Input
                  autoComplete="off"
                  inputMode="decimal"
                  label="Width in mm"
                  name="width"
                  placeholder="38"
                  value={width}
                  onChange={(event) => {
                    setWidth(event.target.value);
                    reset();
                  }}
                />
                <Input
                  autoComplete="off"
                  inputMode="decimal"
                  label="Height in mm"
                  name="height"
                  placeholder="51"
                  value={height}
                  onChange={(event) => {
                    setHeight(event.target.value);
                    reset();
                  }}
                />
              </div>
            )}
            <p className="text-sm text-gray-600">
              {choice === 'common' &&
                'Many passports and visas use this size. '}
              {choice === 'square' && 'This is the size for a US visa. '}
              {choice === 'other' && 'Each side can be from 20 to 90 mm. '}
              Ask your office which size it wants.
            </p>

            <ChoicePicker
              legend="Paper to print on"
              name="paper"
              options={paperOptions}
              value={paper}
              onChange={(value) => {
                setPaper(value);
                reset();
              }}
            />
            <p className="text-sm text-gray-600">
              Most offices want a plain white background. We do not change the
              background or the face.
            </p>
          </fieldset>
        }
        action={
          <>
            {error && <ErrorMessage>{error}</ErrorMessage>}
            <Button
              className="w-full"
              end={ArrowRight}
              isDisabled={!image || !size || isWorking}
              onClick={handleMake}
            >
              {isWorking ? <Working /> : 'Make the photos'}
            </Button>
          </>
        }
      >
        {picker}
        {url && size ? (
          <div className="space-y-3">
            <div
              aria-label="Photo position. Move it with the arrow keys."
              className="relative mx-auto w-full max-w-64 cursor-move touch-none overflow-hidden rounded-xl border-2 border-control bg-gray-100 outline-none select-none focus-visible:ring-3 focus-visible:ring-accent/40"
              role="application"
              style={{ aspectRatio: `${size.width} / ${size.height}` }}
              tabIndex={0}
              onKeyDown={handleKey}
              onPointerCancel={() => {
                pointer.current = null;
              }}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                pointer.current = { x: event.clientX, y: event.clientY };
              }}
              onPointerMove={(event) => {
                if (!pointer.current) return;
                const frame = event.currentTarget;

                move(
                  (event.clientX - pointer.current.x) / frame.clientWidth,
                  (event.clientY - pointer.current.y) / frame.clientHeight,
                );
                pointer.current = { x: event.clientX, y: event.clientY };
              }}
              onPointerUp={() => {
                pointer.current = null;
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
              <img
                key={url}
                alt="Yours, in the frame"
                className="pointer-events-none absolute max-w-none"
                src={url}
                style={
                  area && image
                    ? {
                        width: `${(image.width / area.width) * 100}%`,
                        height: `${(image.height / area.height) * 100}%`,
                        left: `${(-area.left / area.width) * 100}%`,
                        top: `${(-area.top / area.height) * 100}%`,
                      }
                    : { opacity: 0 }
                }
                onError={() => {
                  setUrl('');
                  setFile(null);
                  setError(
                    'This browser could not open the photo. Try a JPEG or PNG copy.',
                  );
                }}
                onLoad={({ currentTarget }) =>
                  setImage({
                    width: currentTarget.naturalWidth,
                    height: currentTarget.naturalHeight,
                  })
                }
              />
              <div
                aria-hidden
                className="pointer-events-none absolute left-1/2 aspect-3/4 -translate-x-1/2 rounded-[50%] border-2 border-dashed border-accent outline-1 outline-white"
                style={{
                  top: `${head.top * 100}%`,
                  height: `${head.height * 100}%`,
                }}
              />
            </div>
            <p className="text-center text-sm text-gray-600">
              Drag the photo. Fit the head, from hair to chin, in the oval.
            </p>
            <label className="block text-sm font-medium">
              Zoom
              <input
                className="mt-1 h-11 w-full accent-accent"
                disabled={isWorking}
                max={MAX_ZOOM}
                min={1}
                step={0.02}
                type="range"
                value={view.zoom}
                onChange={(event) => {
                  const zoom = Number(event.target.value);

                  setView((previous) => ({ ...previous, zoom }));
                  reset();
                }}
              />
            </label>
            {isBlurry && (
              <p className="text-sm font-medium text-amber-800">
                This part of the photo is small, so the print may look blurry.
                Zoom out, or take the photo from closer.
              </p>
            )}
          </div>
        ) : (
          <p className="rounded-2xl bg-field-cyan p-4 text-sm">
            Type the width and height to see the frame.
          </p>
        )}
      </ToolWorkspace>
    </ToolPage>
  );
}
