'use client';

import {
  Copy,
  Eye,
  FileText,
  FileX,
  ImageIcon,
  PenLine,
  RotateCw,
} from 'lucide-react';
import {
  type FormEvent,
  type PropsWithChildren,
  useEffect,
  useRef,
  useState,
} from 'react';

import { PageNav } from '@/components/pdf/page-nav';
import { PageMarker } from '@/components/pdf/page-marker';
import { SignaturePad } from '@/components/pdf/signature-pad';
import { AddTools, MarkTools } from '@/components/pdf/toolbox';
import { useHistory } from '@/components/pdf/use-history';
import { type OpenedPdf, usePdf } from '@/components/pdf/use-pdf';
import { ChoicePicker } from '@/components/tools/choice-picker';
import { ErrorMessage } from '@/components/tools/error-message';
import { FilePicker } from '@/components/tools/file-picker';
import { type PdfOutput, PdfResult } from '@/components/tools/pdf-result';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { formatDate, today } from '@/lib/dates';
import { faceFor, plain } from '@/lib/pdf-font';
import {
  type Changes,
  type Color,
  inks,
  type Mark,
  type PictureMark,
  type Place,
  saveChanges,
  type Shape,
  type ShapeMark,
  type TextMark,
  tick,
} from '@/lib/pdf-marks';
import { readPicture } from '@/lib/pdf-picture';
import { FormProblem } from '@/lib/pdf-text';
import { openPdf, type PdfView, type Size } from '@/lib/pdf-view';
import { cn } from '@/lib/utils';

type Kind = {
  /** Offers the form's fields, text, ticks and the pages themselves. */
  canEdit?: boolean;
  /** Goes after the file's name. */
  suffix: string;
  /** Text of the save button. */
  save: string;
};

type Output = PdfOutput & {
  view: PdfView;
  /** The page to show, by its number in the new file. */
  page: number;
  isFlattened: boolean;
};

/** A mark before it has a place. */
type New =
  | Omit<ShapeMark, keyof Place>
  | Omit<PictureMark, keyof Place>
  | Omit<TextMark, keyof Place>;

type Look = Omit<TextMark, keyof Place | 'kind' | 'text' | 'spacing'>;

const newText: Look = {
  ...plain,
  size: 12,
  underline: false,
  align: 'left',
  color: inks.black,
};

const nothing: Changes = {
  marks: [],
  values: {},
  turns: {},
  removed: [],
};

/** The page where two states differ. */
function changedPage(from: Changes, to: Changes): number | undefined {
  const mark = [...to.marks, ...from.marks].find(
    (one) => !to.marks.includes(one) || !from.marks.includes(one),
  );
  const turned = Object.keys({ ...from.turns, ...to.turns })
    .map(Number)
    .find((number) => from.turns[number] !== to.turns[number]);

  return (
    from.removed.find((number) => !to.removed.includes(number)) ??
    mark?.page ??
    turned
  );
}

function Note({ children }: PropsWithChildren) {
  return <p className="rounded-xl bg-field-amber p-4 text-sm">{children}</p>;
}

/** Choose a PDF, change it on its pages, and save it. */
export function PdfWorkspace(kind: Kind) {
  const { opened, locked, error, isOpening, choose } = usePdf();
  const file = opened?.file ?? locked;

  const handleUnlock = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get('password');

    if (locked) void choose(locked, String(password));
  };

  return (
    <>
      <FilePicker
        accept={{ 'application/pdf': ['.pdf'] }}
        chosen={file?.name}
        disabled={isOpening}
        icon={FileText}
        isSmall={Boolean(opened)}
        label="Choose a PDF"
        multiple={false}
        text={
          opened
            ? `Pages: ${opened.view.pageCount}. Tap to change`
            : 'Tap to choose a PDF'
        }
        onChoose={([chosen]) => void choose(chosen)}
      />
      {isOpening && (
        <p className="flex items-center justify-center gap-2" role="status">
          <Working>opening</Working>
        </p>
      )}
      {locked && (
        <Card className="rounded-2xl p-4">
          <form className="space-y-4" onSubmit={handleUnlock}>
            <p>This PDF is locked. The new PDF gets the same password.</p>
            <Input
              required
              autoComplete="off"
              label="Password"
              name="password"
              type="password"
            />
            <Button className="w-full" type="submit">
              Open the PDF
            </Button>
          </form>
        </Card>
      )}
      {error && <ErrorMessage>{error}</ErrorMessage>}
      {opened && <Pages key={opened.id} {...kind} opened={opened} />}
    </>
  );
}

/** The new file as it is, read back. It proves that the file opens. */
function Preview({ view, page }: { view: PdfView; page: number }) {
  const [failed, setFailed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  // Not sooner: the dialog around it has no width until it is open
  useEffect(() => {
    const element = canvas.current!;
    let gone = false;

    view
      .draw(element, page, 0, element.parentElement!.clientWidth, true)
      .catch(() => !gone && setFailed(true));

    return () => {
      gone = true;
    };
  }, [view, page]);

  return (
    <figure className="space-y-2">
      <div className="overflow-hidden rounded-xl border-2 border-control bg-white">
        <canvas ref={canvas} className="pointer-events-none w-full" />
      </div>
      <figcaption className="text-sm text-gray-600">
        {failed
          ? 'Could not draw the new PDF here.'
          : `Page ${page} of the new PDF. Check that all is in place.`}
      </figcaption>
    </figure>
  );
}

function Pages({
  opened: { file, password, view },
  canEdit = false,
  suffix,
  save,
}: Kind & { opened: OpenedPdf }) {
  const history = useHistory(nothing);
  const [page, setPage] = useState(1);
  const [measured, setMeasured] = useState<{
    page: number;
    turn: number;
    size: Size;
  } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [dialog, setDialog] = useState<
    'sign' | 'more' | 'page' | 'preview' | null
  >(null);
  const nextId = useRef(1);
  const [zoom, setZoom] = useState(1);
  const [typing, setTyping] = useState(false);
  /** Typing in a text, with all that is done meanwhile, is one step for Undo. */
  const typingStep = useRef({ name: '', isNew: false });
  // The look that was used last, for the next text and the next signature or tick
  const [look, setLook] = useState<Look>(newText);
  const [ink, setInk] = useState<Color>(inks.black);
  const [signature, setSignature] = useState<Shape | null>(null);
  const photo = useRef<HTMLInputElement>(null);
  /** Takes the focus when the button that had it goes away. */
  const tools = useRef<HTMLFieldSetElement>(null);
  const [output, setOutput] = useState<Output | null>(null);
  const [error, setError] = useState('');
  const [isWorking, setIsWorking] = useState(false);
  const [isSafe, setIsSafe] = useState(true);
  const isHere = useRef(true);

  const { marks, turns, removed, values } = history.value;
  const all = Array.from({ length: view.pageCount }, (_, index) => index + 1);
  const pages = all.filter((number) => !removed.includes(number));
  const chosen = marks.find(({ id }) => id === selected);
  const ready = marks.filter(
    (mark) => mark.kind !== 'text' || mark.text.trim() !== '',
  );
  // Until the page that is on the screen is measured, nothing can be added
  const turn = turns[page] ?? 0;
  const size =
    measured?.page === page && measured.turn === turn ? measured.size : null;
  const hasChanges =
    ready.length + removed.length > 0 ||
    Object.keys(values).length + Object.keys(turns).length > 0;

  useEffect(() => {
    isHere.current = true;

    return () => {
      isHere.current = false;
    };
  }, []);

  // The new file is open for its preview
  useEffect(() => () => void output?.view.close(), [output]);

  useEffect(() => {
    if (isSafe || !hasChanges) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();

    window.addEventListener('beforeunload', ask);

    return () => window.removeEventListener('beforeunload', ask);
  }, [isSafe, hasChanges]);

  const touched = () => {
    setOutput(null);
    setError('');
    setIsSafe(false);
  };

  const change = (next: Partial<Changes>, step?: string) => {
    history.change(
      { ...history.value, ...next },
      typing ? typingStep.current.name : step,
    );
    touched();
  };

  /** After Undo or Redo. */
  const show = (now: Changes) => {
    const left = all.filter((number) => !now.removed.includes(number));
    // Go where the change was, so that it can be seen
    const target = changedPage(history.value, now) ?? page;

    setSelected(null);
    setPage(left.find((number) => number >= target) ?? left[left.length - 1]);
    touched();
  };

  const startTyping = (isNew: boolean) => {
    typingStep.current = { name: `typing-${nextId.current++}`, isNew };
    setTyping(true);
  };

  const changeMark = (next: Mark, step?: string) => {
    if (next.kind === 'text') {
      const { bold, italic, serif, underline, align, size, color } = next;

      setLook({ bold, italic, serif, underline, align, size, color });
    } else if (next.kind === 'shape') setInk(next.color);
    change(
      { marks: marks.map((mark) => (mark.id === next.id ? next : mark)) },
      step,
    );
  };

  const addText = (text: string) =>
    add({ ...look, kind: 'text', text, spacing: 0 });

  const remove = (mark: Mark) => {
    if (typing && typingStep.current.isNew) history.drop();
    else change({ marks: marks.filter(({ id }) => id !== mark.id) });
    setTyping(false);
    setSelected(null);
  };

  const handleTyping = (next: boolean) => {
    if (next) startTyping(false);
    else if (!typing) return;
    else if (chosen?.kind === 'text' && !chosen.text.trim()) remove(chosen);
    else setTyping(false);
  };

  const add = (mark: New) => {
    if (!size) return;
    const width =
      mark.kind === 'shape'
        ? mark.shape.width * mark.scale
        : mark.kind === 'picture'
          ? mark.width
          : 100;
    // A little lower each time, so that one never hides another
    const count = marks.filter((other) => other.page === page).length;
    const id = nextId.current++;
    const isEmpty = mark.kind === 'text' && !mark.text;

    if (isEmpty) startTyping(true); // the date needs no typing
    change(
      {
        marks: [
          ...marks,
          {
            ...mark,
            id,
            page,
            left: Math.max(0, (size.width - width) / 2),
            top: size.height * 0.4 + ((count * 14) % (size.height * 0.4)),
          },
        ],
      },
      isEmpty ? typingStep.current.name : undefined,
    );
    setSelected(id);
  };

  /** Makes something new small: half the page wide at most, a quarter tall. */
  const scaleFor = (width: number, height: number) =>
    Math.min(150 / width, size!.width / 2 / width, size!.height / 4 / height);

  const sign = (shape: Shape) => {
    setSignature(shape);
    setDialog(null);
    add({
      kind: 'shape',
      shape,
      scale: scaleFor(shape.width, shape.height),
      color: ink,
    });
  };

  const handlePhoto = async (chosenFile?: File) => {
    if (!chosenFile || !size) return;
    setDialog(null);
    setError('');
    setIsWorking(true);
    try {
      const { picture, ...real } = await readPicture(chosenFile);
      const scale = scaleFor(real.width, real.height);

      add({
        kind: 'picture',
        picture,
        width: real.width * scale,
        height: real.height * scale,
      });
    } catch {
      setError(`Could not read ${chosenFile.name}. Try a JPEG or PNG copy.`);
    }
    setIsWorking(false);
  };

  const same = (one: Mark, other: Mark) =>
    (one.kind === 'shape' &&
      other.kind === 'shape' &&
      one.shape === other.shape) ||
    (one.kind === 'picture' &&
      other.kind === 'picture' &&
      one.picture === other.picture) ||
    (one.kind === 'text' && other.kind === 'text' && one.text === other.text);

  const putEverywhere = async (mark: Mark) => {
    const empty = pages.filter(
      (number) =>
        !marks.some((other) => other.page === number && same(mark, other)),
    );
    const here = size!;

    if (empty.length === 0) return;
    setIsWorking(true);
    const sizes = await Promise.all(
      empty.map((number) => view.size(number, turns[number] ?? 0)),
    );

    // The same distance from the bottom right, where people sign
    change({
      marks: [
        ...marks,
        ...empty.map((number, index) => ({
          ...mark,
          id: nextId.current++,
          page: number,
          left: Math.max(0, mark.left + sizes[index].width - here.width),
          top: Math.max(0, mark.top + sizes[index].height - here.height),
        })),
      ],
    });
    setIsWorking(false);
  };

  const handleSave = async () => {
    handleTyping(false);
    setOutput(null);
    setError('');
    setSelected(null);
    setIsWorking(true);
    try {
      const saved = await saveChanges(
        file,
        { ...history.value, marks: ready },
        password,
      );
      const first = ready.find((mark) => pages.includes(mark.page));
      const preview = await openPdf(saved.blob, password);

      // Another file was chosen while this one was saved
      if (!isHere.current) return void preview.close();
      setOutput({
        ...saved,
        name: file.name.replace(/(\.pdf)?$/i, `${suffix}.pdf`),
        view: preview,
        page: pages.indexOf(first?.page ?? page) + 1,
      });
    } catch (reason) {
      setError(
        reason instanceof FormProblem
          ? reason.message
          : 'Could not save this PDF. Your work is still here. Try again, or try a smaller file.',
      );
    }
    setIsWorking(false);
  };

  const turnPage = () => {
    const { [page]: _, ...others } = turns;

    setDialog(null);
    change({
      turns: turn === 270 ? others : { ...others, [page]: turn + 90 },
    });
  };

  const deletePage = () => {
    const place = pages.indexOf(page);

    setDialog(null);
    change({
      removed: [...removed, page],
      marks: marks.filter((mark) => mark.page !== page),
    });
    setSelected(null);
    setPage(pages[place + 1] ?? pages[place - 1]);
  };

  const closeDialog = () => setDialog(null);
  const hasMarksHere = marks.some((mark) => mark.page === page);

  return (
    <>
      {/* The result takes the place of the page, and Back brings it back */}
      <div className="contents" hidden={output !== null}>
        {view.isSigned && (
          <Note>
            This PDF already has a digital signature. Saving a change makes that
            signature invalid.
          </Note>
        )}
        <PageMarker
          disabled={isWorking}
          marks={marks}
          page={page}
          pages={pages}
          selected={selected}
          turn={turn}
          typing={typing}
          values={canEdit ? values : null}
          view={view}
          zoom={zoom}
          onFit={(next) => history.replace({ ...history.value, marks: next })}
          onMarks={(next, step) => {
            const size = next.find(({ id }) => id === selected);

            // The corner was dragged
            if (size?.kind === 'text') setLook({ ...look, size: size.size });
            change({ marks: next }, step);
          }}
          onSelect={setSelected}
          onSize={(next) => setMeasured({ page, turn, size: next })}
          onTyping={handleTyping}
          onValue={(name, value) =>
            change({ values: { ...values, [name]: value } }, `field-${name}`)
          }
          onZoom={setZoom}
        />

        {error && <ErrorMessage>{error}</ErrorMessage>}

        {/* Always in reach, unless the screen is too low for it */}
        <Card
          className={cn(
            'z-10 space-y-1 rounded-2xl p-1',
            typing
              ? 'sticky bottom-2'
              : '[@media(min-height:30rem)]:sticky [@media(min-height:30rem)]:bottom-2',
          )}
          // Or the keyboard would close
          onMouseDown={(event) => typing && event.preventDefault()}
        >
          {!typing && (
            <PageNav
              canRedo={history.canRedo && !isWorking}
              canUndo={history.canUndo && !isWorking}
              page={page}
              pages={pages}
              zoom={zoom}
              onPage={(next) => {
                setSelected(null);
                setPage(next);
              }}
              onRedo={() => show(history.redo())}
              onUndo={() => show(history.undo())}
              onZoom={setZoom}
            />
          )}
          <fieldset
            ref={tools}
            aria-label="Tools"
            className="outline-hidden"
            disabled={isWorking || !size}
            tabIndex={-1}
          >
            {chosen && size ? (
              <MarkTools
                key={chosen.id}
                mark={chosen}
                page={size}
                typing={typing}
                onChange={changeMark}
                onDelete={() => {
                  remove(chosen);
                  tools.current!.focus({ preventScroll: true });
                }}
                onDone={() => {
                  handleTyping(false);
                  setSelected(null);
                  tools.current!.focus({ preventScroll: true });
                }}
                onMore={() => {
                  handleTyping(false);
                  setDialog('more');
                }}
                onRepeat={
                  pages.length > 1
                    ? () => void putEverywhere(chosen)
                    : undefined
                }
                onType={() => handleTyping(true)}
              />
            ) : (
              <AddTools
                hasSignature={signature !== null}
                onDate={() => addText(formatDate(today()))}
                onPage={
                  canEdit && view.canChangePages
                    ? () => setDialog('page')
                    : undefined
                }
                onSign={() => setDialog('sign')}
                onText={canEdit ? () => addText('') : undefined}
                onTick={
                  canEdit
                    ? () =>
                        add({
                          kind: 'shape',
                          shape: tick,
                          scale: 1,
                          color: ink,
                        })
                    : undefined
                }
              />
            )}
          </fieldset>
        </Card>
        <input
          ref={photo}
          hidden
          accept="image/*"
          aria-label="Photo of a signature or stamp"
          type="file"
          onChange={(event) => {
            void handlePhoto(event.target.files?.[0]);
            event.target.value = ''; // so that the same photo works again
          }}
        />
        <Button
          className="w-full"
          isDisabled={!hasChanges || isWorking}
          onClick={handleSave}
          // Typing ends with the click. Sooner, the page would move under the finger
          onMouseDown={(event) => typing && event.preventDefault()}
        >
          {isWorking ? <Working /> : save}
        </Button>
      </div>

      {output && (
        <PdfResult
          backLabel="Back to your PDF"
          output={output}
          onBack={() => setOutput(null)}
          onDownload={() => setIsSafe(true)}
        >
          {output.isFlattened && (
            <Note>The form fields can no longer be typed into.</Note>
          )}
          <Button
            className="w-full"
            variant="outline"
            onClick={() => setDialog('preview')}
          >
            <Eye aria-hidden /> See the new PDF
          </Button>
        </PdfResult>
      )}

      {dialog === 'sign' && (
        <Dialog title="Draw your signature" onClose={closeDialog}>
          <SignaturePad onDone={sign} />
          <div className="flex flex-wrap gap-2 *:flex-auto *:px-4">
            {signature && (
              <Button variant="outline" onClick={() => sign(signature)}>
                <PenLine aria-hidden /> Use the last one
              </Button>
            )}
            <Button variant="outline" onClick={() => photo.current?.click()}>
              <ImageIcon aria-hidden /> Use a photo
            </Button>
          </div>
        </Dialog>
      )}
      {dialog === 'more' && chosen?.kind === 'text' && (
        <Dialog title="More for this text" onClose={closeDialog}>
          <ChoicePicker
            legend="Font"
            name="mark-font"
            options={[
              { value: 'plain', label: 'Plain' },
              { value: 'serif', label: 'Serif' },
            ]}
            value={chosen.serif ? 'serif' : 'plain'}
            onChange={(font) =>
              changeMark({ ...chosen, serif: font === 'serif' })
            }
          />
          {chosen.serif && !faceFor(chosen.text, chosen).serif && (
            <Note>
              Serif does not have all these letters, so this text stays plain.
            </Note>
          )}
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
            Space between letters
            <input
              className="min-w-0 flex-1 accent-gray-900"
              max={30}
              min={0}
              step={0.5}
              type="range"
              value={chosen.spacing}
              onChange={(event) =>
                changeMark(
                  { ...chosen, spacing: Number(event.target.value) },
                  `space-${chosen.id}`,
                )
              }
            />
          </label>
          {pages.length > 1 && (
            <Button
              className="w-full"
              variant="outline"
              onClick={() => {
                closeDialog();
                void putEverywhere(chosen);
              }}
            >
              <Copy aria-hidden /> Put on every page
            </Button>
          )}
        </Dialog>
      )}
      {dialog === 'page' && (
        <Dialog title={`Page ${pages.indexOf(page) + 1}`} onClose={closeDialog}>
          <div className="flex flex-wrap gap-2 *:flex-auto *:px-4">
            <Button
              isDisabled={hasMarksHere}
              variant="outline"
              onClick={turnPage}
            >
              <RotateCw aria-hidden /> Turn page
            </Button>
            <Button
              isDisabled={pages.length === 1}
              variant="outline"
              onClick={deletePage}
            >
              <FileX aria-hidden /> Delete page
            </Button>
          </div>
          {hasMarksHere && (
            <p className="text-sm text-gray-600">
              Turn the page before you add to it.
            </p>
          )}
        </Dialog>
      )}
      {dialog === 'preview' && output && (
        <Dialog title="The new PDF" onClose={closeDialog}>
          <Preview page={output.page} view={output.view} />
        </Dialog>
      )}
    </>
  );
}
