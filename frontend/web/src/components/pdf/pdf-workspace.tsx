'use client';

import {
  BookOpen,
  CalendarDays,
  Check,
  Copy,
  Droplet,
  Eye,
  FileText,
  FileX,
  ImageIcon,
  type LucideIcon,
  PenLine,
  RotateCw,
  Type,
  Undo2,
} from 'lucide-react';
import {
  type ComponentProps,
  type FormEvent,
  type PropsWithChildren,
  useEffect,
  useRef,
  useState,
} from 'react';

import { PageMarker } from '@/components/pdf/page-marker';
import { SignaturePad } from '@/components/pdf/signature-pad';
import { useHistory } from '@/components/pdf/use-history';
import { type OpenedPdf, usePdf } from '@/components/pdf/use-pdf';
import { ErrorMessage } from '@/components/tools/error-message';
import { FilePicker } from '@/components/tools/file-picker';
import { type PdfOutput, PdfResult } from '@/components/tools/pdf-result';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { formatDate, today } from '@/lib/dates';
import { plain } from '@/lib/pdf-font';
import {
  type Changes,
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

const newText = {
  ...plain,
  kind: 'text',
  text: '',
  size: 12,
  spacing: 0,
  underline: false,
  align: 'left',
} as const;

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

/** One button of the bar: a picture over a word. */
function Tool({
  icon: Icon,
  label,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, 'children'> & {
  icon: LucideIcon;
  /** The whole action. It has the short word in it. */
  label: string;
  children: string;
}) {
  return (
    <Button
      aria-label={label}
      className="min-h-14 w-full min-w-0 flex-col gap-1 rounded-xl px-1 py-1.5 text-xs"
      variant="ghost"
      {...props}
    >
      <Icon aria-hidden className="size-5" />
      {children}
    </Button>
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
  const [dialog, setDialog] = useState<'sign' | 'page' | 'preview' | null>(
    null,
  );
  const nextId = useRef(1);
  const [zoom, setZoom] = useState(1);
  const [typing, setTyping] = useState(false);
  /** Typing in a text, with all that is done meanwhile, is one step for Undo. */
  const typingStep = useRef({ name: '', isNew: false });
  const [signature, setSignature] = useState<Shape | null>(null);
  const photo = useRef<HTMLInputElement>(null);
  const [output, setOutput] = useState<Output | null>(null);
  const [error, setError] = useState('');
  const [isWorking, setIsWorking] = useState(false);
  const [isSafe, setIsSafe] = useState(true);
  const isHere = useRef(true);

  const { marks, turns, removed, values } = history.value;
  const all = Array.from({ length: view.pageCount }, (_, index) => index + 1);
  const lastColor = marks.findLast((mark) => mark.kind !== 'picture')?.color;
  const isBlue = lastColor === inks.blue;
  const color = isBlue ? inks.blue : inks.black;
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

  const undo = () => {
    const before = history.undo();

    setSelected(null);
    // Go where the change was, so that it can be seen
    setPage(changedPage(history.value, before) ?? page);
    touched();
  };

  const startTyping = (isNew: boolean) => {
    typingStep.current = { name: `typing-${nextId.current++}`, isNew };
    setTyping(true);
  };

  const remove = (mark: Mark) => {
    if (typing && typingStep.current.isNew) history.drop();
    else change({ marks: marks.filter(({ id }) => id !== mark.id) });
    setTyping(false);
    setSelected(null);
  };

  const handleTyping = (next: boolean) => {
    if (next) startTyping(false);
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
      color,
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

  const changeText = (next: Partial<TextMark>, step: string) =>
    change(
      {
        marks: marks.map((mark) =>
          mark.id === selected && mark.kind === 'text'
            ? { ...mark, ...next }
            : mark,
        ),
      },
      `${step}-${selected}`,
    );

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
        onMarks={(next, step) => change({ marks: next }, step)}
        onPage={(next) => {
          setSelected(null);
          setPage(next);
        }}
        onSelect={setSelected}
        onSize={(next) => setMeasured({ page, turn, size: next })}
        onTyping={handleTyping}
        onValue={(name, value) =>
          change({ values: { ...values, [name]: value } }, `field-${name}`)
        }
        onZoom={setZoom}
      />

      {chosen?.kind === 'text' && canEdit && (
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
          Space between letters
          <input
            className="min-w-0 flex-1 accent-gray-900"
            disabled={isWorking}
            max={30}
            min={0}
            step={0.5}
            type="range"
            value={chosen.spacing}
            onChange={(event) =>
              changeText({ spacing: Number(event.target.value) }, 'space')
            }
          />
        </label>
      )}
      {chosen && pages.length > 1 && (
        <fieldset
          className="flex flex-wrap gap-2 *:flex-auto *:px-4"
          disabled={isWorking || !size}
        >
          <Button variant="outline" onClick={() => void putEverywhere(chosen)}>
            <Copy aria-hidden /> Put on every page
          </Button>
        </fieldset>
      )}
      {error && <ErrorMessage>{error}</ErrorMessage>}

      {/* Always in reach, unless the screen is too low for it */}
      <Card className="z-10 rounded-2xl p-1 [@media(min-height:30rem)]:sticky [@media(min-height:30rem)]:bottom-2">
        <fieldset
          aria-label="Tools"
          className="grid grid-cols-4 gap-1"
          disabled={isWorking || !size}
        >
          <Tool
            icon={PenLine}
            label="Sign"
            variant={canEdit || signature ? 'ghost' : 'primary'}
            onClick={() => setDialog('sign')}
          >
            Sign
          </Tool>
          <Tool
            icon={CalendarDays}
            label="Add today's date"
            onClick={() =>
              add({ ...newText, text: formatDate(today()), color })
            }
          >
            Date
          </Tool>
          {canEdit && (
            <>
              <Tool
                icon={Type}
                label="Add text"
                onClick={() => add({ ...newText, color })}
              >
                Text
              </Tool>
              <Tool
                icon={Check}
                label="Add tick"
                onClick={() =>
                  add({ kind: 'shape', shape: tick, scale: 1, color })
                }
              >
                Tick
              </Tool>
              {view.canChangePages && (
                <Tool
                  icon={BookOpen}
                  label="Turn or delete this page"
                  onClick={() => setDialog('page')}
                >
                  Page
                </Tool>
              )}
            </>
          )}
          <Tool
            icon={Droplet}
            label={isBlue ? 'Blue ink' : 'Black ink'}
            onClick={() =>
              change(
                {
                  marks: marks.map((mark) =>
                    mark.kind === 'picture'
                      ? mark
                      : { ...mark, color: isBlue ? inks.black : inks.blue },
                  ),
                },
                'ink',
              )
            }
          >
            {isBlue ? 'Blue ink' : 'Black ink'}
          </Tool>
          <Tool
            icon={Undo2}
            isDisabled={!history.canUndo}
            label="Undo"
            onClick={undo}
          >
            Undo
          </Tool>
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
        // Before the click, because typing may leave the focus where it is
        onPointerDown={() => {
          if (typing) (document.activeElement as HTMLElement | null)?.blur();
        }}
      >
        {isWorking ? <Working /> : save}
      </Button>

      {output && (
        <PdfResult output={output} onDownload={() => setIsSafe(true)}>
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
