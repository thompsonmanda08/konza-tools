import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import PDFEditPage from '@/app/(tools)/pdf-edit/page';
import PDFSignPage from '@/app/(tools)/pdf-sign/page';
import { downloadBlob } from '@/lib/files';
import type { Field } from '@/lib/pdf-fields';
import { loadFont } from '@/lib/pdf-font';
import { type Changes, inks, saveChanges } from '@/lib/pdf-marks';
import { readPicture } from '@/lib/pdf-picture';
import { FormProblem } from '@/lib/pdf-text';
import { openPdf, PasswordNeeded, type PdfView } from '@/lib/pdf-view';

vi.mock('@/lib/files', async (original) => ({
  ...(await original<typeof import('@/lib/files')>()),
  downloadBlob: vi.fn(),
}));
vi.mock('@/lib/pdf-marks', async (original) => ({
  ...(await original<typeof import('@/lib/pdf-marks')>()),
  saveChanges: vi.fn(),
}));
vi.mock('@/lib/pdf-view', async (original) => ({
  ...(await original<typeof import('@/lib/pdf-view')>()),
  openPdf: vi.fn(),
}));
vi.mock('@/lib/pdf-picture', () => ({ readPicture: vi.fn() }));
vi.mock('@/lib/pdf-font', async (original) => ({
  ...(await original<typeof import('@/lib/pdf-font')>()),
  loadFont: vi.fn(async () => new ArrayBuffer(0)),
}));

const blob = new Blob(['x'.repeat(2048)]);
const file = (name: string) =>
  new File(['x'], name, { type: 'application/pdf' });

const fakeView = (more: Partial<PdfView> = {}): PdfView => ({
  pageCount: 3,
  isSigned: false,
  canMark: true,
  canChangePages: true,
  size: vi.fn(async () => ({ width: 600, height: 800 })),
  fields: vi.fn(async () => [
    {
      kind: 'text',
      name: 'name',
      label: 'Full name',
      value: '',
      left: 0,
      top: 0,
      width: 90,
      height: 20,
    } as Field,
  ]),
  draw: vi.fn(async () => {}),
  close: vi.fn(async () => {}),
  ...more,
});

const button = (name: string) => screen.getByRole('button', { name });
const click = async (name: string) =>
  userEvent.click(await screen.findByRole('button', { name }));

const choose = async (name: string) =>
  userEvent.click(screen.getByRole('radio', { name }));

/** Saves, goes back to the page, and gives what was handed over. */
async function saved() {
  const count = vi.mocked(saveChanges).mock.calls.length;

  await click('Save PDF');
  await waitFor(() => expect(saveChanges).toHaveBeenCalledTimes(count + 1));
  await screen.findByText(/is ready/);
  await click('Back to your PDF');

  return written().marks;
}

async function addText(words: string) {
  await click('Add text');
  await userEvent.type(textbox()!, words);
}

const textbox = () => screen.queryByRole('textbox', { name: 'Text' });

/** What was last handed over to be written. */
const written = () => vi.mocked(saveChanges).mock.lastCall![1] as Changes;

beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
  vi.mocked(saveChanges).mockReset().mockResolvedValue({
    blob,
    pages: 3,
    isFlattened: false,
  });
  vi.mocked(openPdf)
    .mockReset()
    .mockImplementation(async () => fakeView());
  vi.mocked(downloadBlob).mockReset();
});

async function open(Page: () => React.ReactNode, name = 'a.pdf') {
  render(<Page />);
  await userEvent.upload(screen.getByLabelText('Choose a PDF'), file(name));
}

const ready = () =>
  waitFor(() => expect(button("Add today's date")).toBeEnabled());

async function draw() {
  await click('Sign');
  const pad = screen.getByRole('img', { name: 'Draw your signature' });

  fireEvent.pointerDown(pad, { clientX: 10, clientY: 40, pointerId: 1 });
  fireEvent.pointerMove(pad, { clientX: 80, clientY: 20, pointerId: 1 });
  fireEvent.pointerMove(pad, { clientX: 160, clientY: 50, pointerId: 1 });
  fireEvent.pointerUp(pad, { pointerId: 1 });
  await click('Use this signature');
}

const turnPage = async () => {
  await click('Turn or delete this page');
  await click('Turn page');
};
const deletePage = async () => {
  await click('Turn or delete this page');
  await click('Delete page');
};

const width = (mark: Changes['marks'][number]) =>
  mark.kind === 'shape' ? mark.shape.width * mark.scale : null;

describe('PDF Sign', () => {
  it('signs, shows the new file and saves it', async () => {
    await open(PDFSignPage);
    await ready();
    expect(button('Save signed PDF')).toBeDisabled();
    await draw();
    await screen.findByRole('button', { name: 'Signature' });
    await click('Save signed PDF');

    expect(await screen.findByText(/3 pages, 2 KB/)).toBeInTheDocument();
    const [mark] = written().marks;

    expect(screen.queryByRole('dialog')).toBeNull();
    await click('See the new PDF');
    expect(screen.getByRole('dialog', { name: 'The new PDF' })).toBeVisible();
    expect(screen.getByText(/Page 1 of the new PDF/)).toBeVisible();
    await click('Close');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(written().marks).toHaveLength(1);
    expect(mark).toMatchObject({ page: 1, kind: 'shape' });
    expect(width(mark)).toBeCloseTo(150);
    // The new file is opened to show it
    expect(vi.mocked(openPdf).mock.lastCall![0]).toBe(blob);
    await click('Download a_signed.pdf');
    expect(downloadBlob).toHaveBeenCalledWith(blob, 'a_signed.pdf');

    // The result takes the place of the page until Back
    expect(screen.queryByRole('button', { name: 'Sign' })).toBeNull();
    await click('Back to your PDF');
    expect(screen.queryByText(/is ready/)).toBeNull();
    await click('Sign');
    await click('Use the last one');
    expect(screen.queryByText(/is ready/)).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Signature' })).toHaveLength(
      2,
    );
  });

  it('puts a signature on every page that has none', async () => {
    await open(PDFSignPage);
    await ready();
    await draw();
    expect(button('Put on every page')).toBeVisible();
    await click('Next page');
    await ready();
    await click('Sign');
    await click('Use the last one');
    await click('Put on every page');
    await waitFor(() => expect(button('Save signed PDF')).toBeEnabled());
    await click('Save signed PDF');
    await waitFor(() => expect(saveChanges).toHaveBeenCalled());
    expect(
      written()
        .marks.map(({ page }) => page)
        .sort(),
    ).toEqual([1, 2, 3]);
  });

  it('takes a photo and a blue date, and undoes them', async () => {
    vi.mocked(readPicture).mockResolvedValue({
      picture: new Blob(['p']),
      width: 1000,
      height: 500,
    });
    await open(PDFSignPage);
    await ready();
    const photo = screen.getByLabelText('Photo of a signature or stamp');

    fireEvent.change(photo, {
      target: { files: [new File(['x'], 's.jpg', { type: 'image/jpeg' })] },
    });
    await screen.findByRole('button', { name: 'Picture' });
    await click('Done');
    await click("Add today's date");
    await click('Color: black');
    await choose('Blue');
    await click('Save signed PDF');
    await waitFor(() => expect(saveChanges).toHaveBeenCalled());
    expect(written()).toMatchObject({
      marks: [
        { kind: 'picture', width: 150, height: 75 },
        {
          kind: 'text',
          text: expect.stringMatching(/^\d+ \w+ \d{4}$/),
          color: inks.blue,
        },
      ],
    });
    await screen.findByText(/is ready/);
    await click('Back to your PDF');

    await click('Undo');
    await click('Undo');
    await click('Undo');
    expect(screen.queryByRole('button', { name: 'Picture' })).toBeNull();
    expect(button('Undo')).toBeDisabled();
    expect(button('Save signed PDF')).toBeDisabled();

    vi.mocked(readPicture).mockRejectedValue(new Error('no'));
    fireEvent.change(photo, {
      target: { files: [new File(['x'], 's.heic', { type: 'image/heic' })] },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('s.heic');
  });

  it('asks before the page closes, until the file is saved', async () => {
    const leave = () => {
      const event = createEvent('beforeunload', window, { cancelable: true });

      fireEvent(window, event);

      return event.defaultPrevented;
    };

    await open(PDFSignPage);
    await ready();
    expect(leave()).toBe(false);
    await click("Add today's date");
    expect(leave()).toBe(true);
    await click('Save signed PDF');
    await click('Download a_signed.pdf');
    expect(leave()).toBe(false);
  });

  it('opens a locked file with its password', async () => {
    vi.mocked(openPdf).mockImplementation(async (_, password) => {
      if (password !== '1234') throw new PasswordNeeded();

      return fakeView();
    });
    await open(PDFSignPage);
    const password = await screen.findByLabelText(/Password/);

    expect(screen.queryByRole('alert')).toBeNull();
    await userEvent.type(password, 'no{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again');
    await userEvent.type(screen.getByLabelText(/Password/), '1234{Enter}');
    await ready();
    await click("Add today's date");
    await click('Save signed PDF');
    await screen.findByText(/is ready/);
    expect(vi.mocked(saveChanges).mock.lastCall![2]).toBe('1234');
    expect(vi.mocked(openPdf).mock.lastCall![1]).toBe('1234');
  });

  it('says why a file cannot be used', async () => {
    vi.mocked(openPdf).mockResolvedValueOnce(fakeView({ canMark: false }));
    await open(PDFSignPage);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'does not allow changes',
    );

    vi.mocked(openPdf).mockRejectedValueOnce(new Error('damaged'));
    await userEvent.upload(
      screen.getByLabelText('Choose a PDF'),
      file('b.pdf'),
    );
    expect(await screen.findByText(/Could not read b.pdf/)).toBeVisible();

    vi.mocked(openPdf).mockResolvedValueOnce(fakeView({ isSigned: true }));
    await userEvent.upload(
      screen.getByLabelText('Choose a PDF'),
      file('c.pdf'),
    );
    expect(
      await screen.findByText(/already has a digital signature/),
    ).toBeVisible();
  });

  it('offers no download when the new file does not open', async () => {
    await open(PDFSignPage);
    await ready();
    await click("Add today's date");
    vi.mocked(openPdf).mockRejectedValueOnce(new Error('broken'));
    await click('Save signed PDF');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save',
    );
    expect(screen.queryByText(/is ready/)).toBeNull();
  });

  it('keeps a tall signature small, and closes a result nobody waits for', async () => {
    vi.mocked(readPicture).mockResolvedValue({
      picture: new Blob(['p']),
      width: 10,
      height: 1000,
    });
    await open(PDFSignPage);
    await ready();
    fireEvent.change(screen.getByLabelText('Photo of a signature or stamp'), {
      target: { files: [new File(['x'], 's.jpg', { type: 'image/jpeg' })] },
    });
    await screen.findByRole('button', { name: 'Picture' });
    const late = fakeView();
    let finish = (_: PdfView) => {};

    vi.mocked(openPdf).mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    );
    await click('Save signed PDF');
    await waitFor(() => expect(openPdf).toHaveBeenCalledTimes(2));
    expect(written().marks[0]).toMatchObject({ width: 2, height: 200 });
    await userEvent.upload(
      screen.getByLabelText('Choose a PDF'),
      file('b.pdf'),
    );
    finish(late);
    await waitFor(() => expect(late.close).toHaveBeenCalled());
  });

  it('waits for the size of a page before anything is added', async () => {
    const view = fakeView();

    vi.mocked(openPdf).mockResolvedValue(view);
    await open(PDFSignPage);
    await ready();
    vi.mocked(view.size).mockReturnValue(new Promise(() => {}));
    await click('Next page');
    expect(button('Sign')).toBeDisabled();
  });

  it('does not offer to edit', async () => {
    await open(PDFSignPage);
    await ready();
    for (const name of ['Add text', 'Add tick', 'Turn or delete this page']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.queryByLabelText('Full name')).toBeNull();
  });

  it('ignores a slow file that was replaced', async () => {
    const slow = fakeView({ pageCount: 99 });
    let finish = (_: PdfView) => {};

    vi.mocked(openPdf).mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    );
    const { unmount } = render(<PDFSignPage />);

    await userEvent.upload(
      screen.getByLabelText('Choose a PDF'),
      file('a.pdf'),
    );
    unmount();
    finish(slow);
    await waitFor(() => expect(slow.close).toHaveBeenCalled());
  });
});

describe('PDF Editor', () => {
  it('writes text, ticks and field values', async () => {
    vi.mocked(saveChanges).mockResolvedValue({
      blob,
      pages: 3,
      isFlattened: true,
    });
    await open(PDFEditPage);
    await ready();
    await click('Add text');
    const text = screen.getByRole('textbox', { name: 'Text' });

    expect(text).toHaveFocus();
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.type(text, 'Plot 5{Enter}Lusaka{Escape}');
    expect(screen.queryByRole('textbox', { name: 'Text' })).toBeNull();
    await click('More');
    fireEvent.change(screen.getByLabelText('Space between letters'), {
      target: { value: '4' },
    });
    await click('Close');
    await click('Done');
    await click('Add tick');
    await click('Done');
    await click('Add text'); // left empty
    await userEvent.type(screen.getByLabelText('Full name'), 'Mwila');
    await click('Save PDF');
    await screen.findByText(/is ready/);
    expect(written()).toMatchObject({
      values: { name: 'Mwila' },
      marks: [
        { kind: 'text', text: 'Plot 5\nLusaka', size: 12, spacing: 4 },
        { kind: 'shape' },
      ],
    });
    expect(screen.getByText(/can no longer be typed/)).toBeVisible();
    expect(button('Download a_edited.pdf')).toBeVisible();

    // A whole field at once, not one letter
    await click('Back to your PDF');
    await click('Undo');
    expect(screen.getByLabelText('Full name')).toHaveValue('');
  });

  it('forgets a new text that stays empty', async () => {
    await open(PDFEditPage);
    await ready();
    await click('Add text');
    await userEvent.keyboard('{Escape}');
    expect(textbox()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Empty text' })).toBeNull();
    expect(button('Undo')).toBeDisabled();

    await click('Add text');
    await userEvent.keyboard('Ab{Backspace}{Backspace}{Escape}');
    expect(button('Undo')).toBeDisabled();
  });

  it('types in a text at the second tap', async () => {
    await open(PDFEditPage);
    await ready();
    await click('Add text');
    await userEvent.keyboard('Plot 5');
    await userEvent.click(document.querySelector('canvas')!);
    expect(textbox()).toBeNull();

    await click('Plot 5');
    expect(textbox()).toBeNull();
    await click('Plot 5');
    expect(textbox()).toHaveFocus();
    expect(textbox()).toHaveValue('Plot 5');

    // What was emptied is gone, and comes back with its words
    await userEvent.clear(textbox()!);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Empty text' })).toBeNull();
    await click('Undo');
    expect(button('Plot 5')).toBeVisible();

    button('Plot 5').focus();
    await userEvent.keyboard('{Enter}');
    expect(textbox()).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(button('Plot 5')).toHaveFocus();
  });

  it('ends typing when another mark is touched', async () => {
    await open(PDFEditPage);
    await ready();
    await click('Add text');
    await userEvent.keyboard('One');
    await userEvent.click(document.querySelector('canvas')!);
    await click('Add text');
    // Not the finger's other events: a phone may leave the focus where it was
    fireEvent.pointerDown(button('One'), { pointerId: 1 });
    expect(textbox()).toBeNull();
    expect(button('One')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Empty text' })).toBeNull();
  });

  it('puts the result in place of the page, and Back brings it back', async () => {
    const resized: (() => void)[] = [];

    vi.spyOn(globalThis, 'ResizeObserver').mockImplementation(function (
      this: ResizeObserver,
      callback: ResizeObserverCallback,
    ) {
      resized.push(() => callback([], this));
      return { observe() {}, unobserve() {}, disconnect() {} } as never;
    });
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100);
    await open(PDFEditPage);
    await ready();
    await addText('Paid');
    await click('Done');
    await click('Save PDF');
    await screen.findByText(/is ready/);
    expect(screen.queryByRole('button', { name: 'Add text' })).toBeNull();

    // A hidden page has no width, and its texts must stay where they are
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(0);
    act(() => resized.forEach((resize) => resize()));
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
    await click('Back to your PDF');
    act(() => resized.forEach((resize) => resize()));
    expect(screen.queryByText(/is ready/)).toBeNull();
    expect(await saved()).toMatchObject([{ text: 'Paid' }]);
  });

  it('moves a text that grew past the edge back onto the page', async () => {
    // 400 points once typing ends and the zoom goes back to 1
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(400);
    await open(PDFEditPage);
    await ready();
    await click('Add text');
    await userEvent.keyboard('A long line{Escape}');
    await click('Save PDF');
    await waitFor(() => expect(saveChanges).toHaveBeenCalled());
    expect(written().marks).toMatchObject([{ left: 200 }]);
    await click('Back to your PDF');
    await click('Undo');
    expect(button('Undo')).toBeDisabled();
  });

  it('saves at one tap while typing', async () => {
    await open(PDFEditPage);
    await ready();
    await addText('Paid');
    const save = button('Save PDF');

    // Nothing may move before the click, or it lands on another button
    fireEvent.pointerDown(save);
    expect(fireEvent.mouseDown(save)).toBe(false);
    expect(textbox()).toHaveFocus();
    fireEvent.click(save);
    expect(textbox()).toBeNull();
    await screen.findByText(/is ready/);
    expect(written().marks).toMatchObject([{ text: 'Paid' }]);
  });

  it('does not scroll back to a text when typing ends', async () => {
    await open(PDFEditPage);
    await ready();
    await addText('Paid');
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');

    await userEvent.keyboard('{Escape}');
    expect(scroll).not.toHaveBeenCalled();
  });

  it('measures again after a tap on another mark, and a late font', async () => {
    let wide = 10; // points
    let finish = (_: ArrayBuffer) => {};

    // In pixels at the zoom of the moment: 12-point letters give the scale
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(
      function (this: HTMLElement) {
        const letters = this.querySelector<HTMLElement>('[style*="font-size"]');

        return (wide * (parseFloat(letters?.style.fontSize ?? '') || 12)) / 12;
      },
    );
    await open(PDFEditPage);
    await ready();
    await click('Add tick');
    await click('Done');
    await addText('A long line');
    wide = 400;
    fireEvent.pointerDown(button('Tick'), { pointerId: 1 });
    fireEvent.pointerUp(button('Tick'), { pointerId: 1 });
    expect((await saved())[1]).toMatchObject({ left: 200 });

    await click('A long line');
    vi.mocked(loadFont).mockReturnValueOnce(
      new Promise((resolve) => (finish = resolve)),
    );
    await click('Bold');
    wide = 500;
    finish(new ArrayBuffer(0));
    await waitFor(async () =>
      expect((await saved())[1]).toMatchObject({ left: 100 }),
    );
  });

  it('keeps Escape for the keyboard of another language', async () => {
    await open(PDFEditPage);
    await ready();
    await click('Add text');
    fireEvent.keyDown(textbox()!, { key: 'Escape', isComposing: true });
    expect(textbox()).toHaveFocus();
  });

  it('keeps the focus in the tools after Done and Delete', async () => {
    await open(PDFEditPage);
    await ready();
    const tools = screen.getByRole('group', { name: 'Tools' });

    await addText('Paid');
    await click('Done');
    expect(tools).toHaveFocus();
    expect(button('Paid')).toBeVisible();
    await click('Paid');
    await click('Delete');
    expect(tools).toHaveFocus();
  });

  it('zooms in as far as typing needs, and back out after', async () => {
    const view = fakeView({
      size: vi.fn(async () => ({ width: 2400, height: 3200 })),
    });
    const drawn = () => vi.mocked(view.draw).mock.lastCall![3];

    vi.mocked(openPdf).mockResolvedValue(view);
    await open(PDFEditPage);
    await ready();
    await click('Add text');
    await waitFor(() => expect(drawn()).toBe(2400));
    await userEvent.keyboard('Plot 5{Escape}');
    expect(drawn()).toBe(2400); // still on the text
    await click('Done');
    await waitFor(() => expect(drawn()).toBe(600));
  });

  it('keeps a text on the page while it is typed', async () => {
    // Wide only once typed, when the zoom for typing is there
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(
      () => ((textbox() as HTMLTextAreaElement | null)?.value ? 800 : 10),
    );
    await open(PDFEditPage);
    await ready();
    await click('Add text');
    await userEvent.keyboard('A long line');
    // 800 pixels are 533 points at the zoom for typing: 67 from the left
    await waitFor(() =>
      expect(textbox()!.closest<HTMLElement>('div')!.style.left).toBe('100px'),
    );
  });

  it('keeps what is typed in sight, also when the keyboard opens', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');

    await open(PDFEditPage);
    await ready();
    await click('Add text');
    for (const act of [
      () => userEvent.keyboard('a'),
      () => fireEvent(window, new Event('resize')),
    ]) {
      scroll.mockClear();
      await act();
      expect(scroll.mock.contexts.at(-1)).toContainElement(textbox());
    }
  });

  it('keeps the corner off a mark that is smaller than it', async () => {
    await open(PDFEditPage);
    await ready();
    await click('Add tick');
    expect(screen.getByTestId('resize')).toHaveStyle({ margin: '0px' });
    for (let i = 0; i < 12; i++) fireEvent.click(button('Larger'));
    expect(screen.getByTestId('resize')).toHaveStyle({ margin: '-8px' });
  });

  it('sizes a tick by its corner, as one step', async () => {
    await open(PDFEditPage);
    await ready();
    await click('Add tick');
    const handle = screen.getByTestId('resize');

    for (const [name, clientX] of [
      ['pointerDown', 10],
      ['pointerMove', 17],
      ['pointerMove', 24],
      ['pointerUp', 24],
    ] as const) {
      fireEvent[name](handle, { clientX, clientY: 10, pointerId: 1 });
    }
    await click('Save PDF');
    await waitFor(() => expect(saveChanges).toHaveBeenCalled());
    expect(written().marks).toMatchObject([{ scale: 2 }]);
    await click('Back to your PDF');

    await click('Undo');
    await click('Save PDF');
    await waitFor(() => expect(saveChanges).toHaveBeenCalledTimes(2));
    expect(written().marks).toMatchObject([{ scale: 1 }]);
  });

  it('turns and deletes pages, and brings them back', async () => {
    await open(PDFEditPage);
    await ready();
    await turnPage();
    await click('Next page');
    await ready();
    await click('Add tick');
    await click('Done');
    await click('Turn or delete this page');
    expect(button('Turn page')).toBeDisabled();
    expect(screen.getByText(/Turn the page before/)).toBeVisible();
    await click('Delete page');
    expect(screen.getByText(/of 2$/)).toBeVisible();
    await ready();
    await click('Save PDF');
    await waitFor(() => expect(saveChanges).toHaveBeenCalled());
    expect(written()).toMatchObject({
      turns: { 1: 90 },
      removed: [2],
      marks: [],
    });
    await click('Back to your PDF');

    await click('Undo');
    expect(screen.getByText(/of 3$/)).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Tick' })).toBeVisible();

    await deletePage();
    await ready();
    await deletePage();
    await click('Turn or delete this page');
    expect(button('Delete page')).toBeDisabled();
  });

  it('goes to the page where Undo changed something', async () => {
    const onPage = (number: string) =>
      waitFor(() =>
        expect(screen.getByRole('textbox', { name: 'Page' })).toHaveValue(
          number,
        ),
      );

    await open(PDFEditPage);
    await ready();
    await click('Add tick');
    await click('Next page');
    await ready();
    await turnPage();
    await click('Next page');
    await onPage('3');
    await click('Undo');
    await onPage('2');
    await click('Undo');
    await onPage('1');
    await click('Redo');
    await click('Next page');
    await click('Redo');
    await onPage('2');
    // The page that is deleted again cannot be shown
    await ready();
    await deletePage();
    await click('Undo');
    await onPage('2');
    await click('Redo');
    await onPage('2');
    expect(screen.getByText(/of 2$/)).toBeVisible();
  });

  it('forgets a page that was turned all the way round', async () => {
    await open(PDFEditPage);
    await ready();
    for (let i = 0; i < 4; i++) {
      await ready();
      await turnPage();
    }
    expect(button('Save PDF')).toBeDisabled();
  });

  it('gives a text its look', async () => {
    await open(PDFEditPage);
    await ready();
    await addText('Paid');
    for (const name of ['Bold', 'Underline', 'Larger', 'Larger']) {
      await click(name);
    }
    expect(button('Bold')).toHaveAttribute('aria-pressed', 'true');
    await click('Color: black');
    await choose('Red');
    expect(button('Color: red')).toBeVisible();
    expect(textbox()).toHaveFocus();
    await click('Done');
    const look = {
      bold: true,
      italic: false,
      underline: true,
      size: 14,
      color: inks.red,
    };

    // The next text looks the same, and a tick does not
    await addText('Again');
    await click('Done');
    await click('Add tick');
    await click('Done');
    expect(await saved()).toMatchObject([
      { text: 'Paid', ...look },
      { text: 'Again', ...look, spacing: 0 },
      { kind: 'shape', color: inks.black },
    ]);
  });

  it('keeps the space between letters to its own text', async () => {
    await open(PDFEditPage);
    await ready();
    await click("Add today's date");
    await click('More');
    fireEvent.change(screen.getByLabelText('Space between letters'), {
      target: { value: '9' },
    });
    await click('Close');
    await click('Done');
    await click("Add today's date");
    expect(await saved()).toMatchObject([{ spacing: 9 }, { spacing: 0 }]);
  });

  it('keeps the focus in the text while its look changes', async () => {
    await open(PDFEditPage);
    await ready();
    await addText('Plo');
    await click('Bold');
    await userEvent.keyboard('t');
    expect(textbox()).toHaveFocus();
    expect(textbox()).toHaveValue('Plot');
    expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull();
    await click('Done');
    expect(button('Next page')).toBeVisible();
    expect(textbox()).toBeNull();
  });

  it('starts typing with a button too', async () => {
    await open(PDFEditPage);
    await ready();
    await click("Add today's date");
    expect(textbox()).toBeNull();
    await click('Type');
    expect(textbox()).toHaveFocus();
  });

  it('sizes text from 6 to 48 points, and marks by a tenth', async () => {
    await open(PDFEditPage);
    await ready();
    await click("Add today's date");
    for (let size = 12; size < 48; size++) fireEvent.click(button('Larger'));
    expect(button('Larger')).toBeDisabled();
    for (let size = 48; size > 6; size--) fireEvent.click(button('Smaller'));
    expect(button('Smaller')).toBeDisabled();

    // All of it is one step
    await click('Undo');
    await click('Add tick');
    await click('Larger');
    await click('Done');
    expect(await saved()).toMatchObject([
      { size: 12 },
      { scale: expect.closeTo(1.1) },
    ]);
  });

  it('aligns only text of several lines', async () => {
    await open(PDFEditPage);
    await ready();
    await addText('Plot 5');
    expect(button('Align: left')).toBeDisabled();
    await userEvent.keyboard('{Enter}Lusaka');
    await click('Align: left');
    await click('Align: center');
    expect(button('Align: right')).toBeEnabled();
    await click('Done');
    expect(await saved()).toMatchObject([{ align: 'right' }]);
  });

  it('offers serif, and says when it does not work', async () => {
    await open(PDFEditPage);
    await ready();
    await addText('Lusaka');
    await click('More');
    expect(textbox()).toBeNull();
    await choose('Serif');
    expect(screen.queryByText(/stays plain/)).toBeNull();
    await click('Close');
    await click('Type');
    await userEvent.keyboard('ŋ');
    await click('More');
    expect(screen.getByText(/stays plain/)).toBeVisible();
    await click('Put on every page');
    await waitFor(() => expect(button('Save PDF')).toBeEnabled());
    expect(screen.queryByRole('dialog')).toBeNull();
    const marks = await saved();

    expect(marks).toHaveLength(3);
    expect(marks[0]).toMatchObject({ serif: true, text: 'Lusakaŋ' });
  });

  it('deletes what is selected', async () => {
    await open(PDFEditPage);
    await ready();
    await click('Add tick');
    await click('Delete');
    expect(screen.queryByRole('button', { name: 'Tick' })).toBeNull();
    await click('Undo');
    expect(button('Tick')).toBeVisible();

    // Gone without a trace
    await click('Undo');
    await addText('Oh');
    await click('Delete');
    expect(textbox()).toBeNull();
    expect(button('Undo')).toBeDisabled();
  });

  it('brings back what was undone, until something else changes', async () => {
    await open(PDFEditPage);
    await ready();
    expect(button('Redo')).toBeDisabled();
    await click('Add tick');
    await click('Undo');
    expect(screen.queryByRole('button', { name: 'Tick' })).toBeNull();
    await click('Redo');
    expect(button('Tick')).toBeVisible();
    await click('Undo');
    await click("Add today's date");
    expect(button('Redo')).toBeDisabled();
  });

  it('offers a signature two colors, and a picture none', async () => {
    vi.mocked(readPicture).mockResolvedValue({
      picture: new Blob(['p']),
      width: 100,
      height: 50,
    });
    await open(PDFEditPage);
    await ready();
    await draw();
    await click('Color: black');
    expect(
      screen
        .getAllByRole('radio')
        .map((radio) => radio.getAttribute('aria-label')),
    ).toEqual(['Black', 'Blue']);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(button('Color: black')).toHaveFocus();

    fireEvent.change(screen.getByLabelText('Photo of a signature or stamp'), {
      target: { files: [new File(['x'], 's.jpg', { type: 'image/jpeg' })] },
    });
    await screen.findByRole('button', { name: 'Picture' });
    expect(screen.queryByRole('button', { name: /^Color/ })).toBeNull();
    expect(button('Larger')).toBeEnabled();
  });

  it('leaves pages alone when the author does not allow it', async () => {
    vi.mocked(openPdf).mockResolvedValue(fakeView({ canChangePages: false }));
    await open(PDFEditPage);
    await ready();
    expect(
      screen.queryByRole('button', { name: 'Turn or delete this page' }),
    ).toBeNull();
  });

  it('says what the user can put right', async () => {
    vi.mocked(saveChanges).mockRejectedValue(new FormProblem('Take out 你'));
    await open(PDFEditPage);
    await ready();
    await click('Add tick');
    await click('Save PDF');
    expect(await screen.findByRole('alert')).toHaveTextContent('Take out 你');
  });
});
