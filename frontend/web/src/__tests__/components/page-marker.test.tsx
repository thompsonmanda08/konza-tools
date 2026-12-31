import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, useState } from 'react';

import { PageNav } from '@/components/pdf/page-nav';
import { PageMarker, resized } from '@/components/pdf/page-marker';
import type { Field } from '@/lib/pdf-fields';
import { plain } from '@/lib/pdf-font';
import { inks, type Mark, tick } from '@/lib/pdf-marks';
import type { PdfView } from '@/lib/pdf-view';

type Props = ComponentProps<typeof PageMarker>;

const fields: Field[] = [
  { kind: 'text', name: 'name', label: 'Full name', value: 'Old' },
  { kind: 'check', name: 'agree', label: 'I agree', value: '', option: 'Yes' },
  { kind: 'radio', name: 'sex', label: 'Male', value: '', option: 'M' },
  {
    kind: 'choice',
    name: 'city',
    label: 'City',
    value: '',
    options: [{ value: 'NDL', label: 'Ndola' }],
  },
  { kind: 'text', name: 'no', label: 'Number', value: '42', isReadOnly: true },
].map(
  (field) => ({ left: 0, top: 0, width: 90, height: 12, ...field }) as Field,
);

const makeView = () =>
  ({
    pageCount: 5,
    size: vi.fn(async () => ({ width: 300, height: 500 })),
    fields: vi.fn(async () => fields),
    draw: vi.fn(async () => {}),
  }) as unknown as PdfView;

const mark: Mark = {
  id: 1,
  page: 1,
  left: 100,
  top: 100,
  kind: 'shape',
  shape: tick,
  scale: 1,
  color: inks.black,
};

beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
});

/** Keeps marks, page and choice, as the real screen does. */
async function show(props: Partial<Props> = {}) {
  const view = props.view ?? makeView();
  const onMarks = vi.fn();
  const onValue = vi.fn();

  function Screen() {
    const [marks, setMarks] = useState(props.marks ?? [mark]);
    const [page, setPage] = useState(1);
    const [selected, setSelected] = useState<number | null>(null);
    const [zoom, setZoom] = useState(1);
    const [typing, setTyping] = useState(false);

    return (
      <>
        <PageMarker
          disabled={false}
          pages={[1, 2, 4]}
          turn={0}
          values={null}
          view={view}
          onSize={() => {}}
          onValue={onValue}
          {...props}
          marks={marks}
          page={page}
          selected={selected}
          typing={typing}
          zoom={zoom}
          onFit={setMarks}
          onMarks={(next, step) => {
            onMarks(next, step);
            setMarks(next);
          }}
          onSelect={setSelected}
          onTyping={setTyping}
          onZoom={setZoom}
        />
        <PageNav
          canRedo={false}
          canUndo={false}
          page={page}
          pages={[1, 2, 4]}
          zoom={zoom}
          onPage={setPage}
          onRedo={() => {}}
          onUndo={() => {}}
          onZoom={setZoom}
        />
      </>
    );
  }
  render(<Screen />);
  await waitFor(() => expect(view.draw).toHaveBeenCalled());

  return { view, onMarks, onValue };
}

const button = (name: string) => screen.getByRole('button', { name });

function drag(element: HTMLElement, x: number, y: number) {
  fireEvent.pointerDown(element, { clientX: 10, clientY: 10, pointerId: 1 });
  fireEvent.pointerMove(element, {
    clientX: 10 + x / 2,
    clientY: 10,
    pointerId: 1,
  });
  fireEvent.pointerMove(element, {
    clientX: 10 + x,
    clientY: 10 + y,
    pointerId: 1,
  });
  fireEvent.pointerUp(element, { pointerId: 1 });
}

describe('PageMarker', () => {
  it('moves a mark with a finger, as one change', async () => {
    const { onMarks } = await show();

    drag(button('Tick'), 40, 20);
    expect(onMarks).toHaveBeenCalledTimes(1);
    expect(onMarks.mock.calls[0][0][0]).toMatchObject({ left: 120, top: 110 });

    drag(button('Tick'), 5000, -5000);
    expect(onMarks.mock.calls[1][0][0]).toMatchObject({
      left: 300 - tick.width,
      top: 0,
    });
  });

  it('moves a mark with the keyboard', async () => {
    const { onMarks } = await show();
    const last = () => onMarks.mock.calls.at(-1)![0];

    await userEvent.click(button('Tick'));
    fireEvent.keyDown(button('Tick'), { key: 'ArrowRight' });
    expect(last()[0]).toMatchObject({ left: 101, top: 100 });
    fireEvent.keyDown(button('Tick'), { key: 'ArrowUp', shiftKey: true });
    expect(last()[0]).toMatchObject({ left: 101, top: 90 });
  });

  it('sizes each kind of mark, within limits', () => {
    const page = { width: 300, height: 500 };
    const words = {
      ...mark,
      ...plain,
      kind: 'text',
      size: 12,
    } as unknown as Mark;
    const picture = {
      ...mark,
      kind: 'picture',
      width: 100,
      height: 50,
    } as unknown as Mark;

    expect(resized(words, 13 / 12, page)).toMatchObject({ size: 13 });
    expect(resized(words, 9, page)).toMatchObject({ size: 48 });
    expect(resized(words, 0.1, page)).toMatchObject({ size: 6 });
    expect(resized(picture, 0.6, page)).toMatchObject({
      width: 60,
      height: 30,
    });
    expect(resized(picture, 9, page)).toMatchObject({
      width: 300,
      height: 150,
    });
    expect(resized(mark, 0.01, page)).toMatchObject({ scale: 10 / 14 });
    // A tall one stops at the height of the page
    expect(
      resized({ ...picture, width: 50, height: 250 } as Mark, 9, page),
    ).toMatchObject({ width: 100, height: 500 });
    // It stays on the page
    expect(resized({ ...picture, left: 190 } as Mark, 2, page)).toMatchObject({
      left: 100,
      width: 200,
    });
  });

  it('does not take a shaking finger for a drag', async () => {
    const { onMarks } = await show();

    drag(button('Tick'), 3, 2);
    expect(onMarks).not.toHaveBeenCalled();
  });

  it('does not type after a drag', async () => {
    const words = { ...mark, ...plain, kind: 'text', text: 'Hi', size: 12 };

    await show({ marks: [{ ...words, spacing: 0 } as Mark] });
    await userEvent.click(button('Hi'));
    drag(button('Hi'), 40, 20);
    fireEvent.click(button('Hi'), { detail: 1 });
    expect(screen.queryByRole('textbox', { name: 'Text' })).toBeNull();
  });

  it('shows serif text with letters that Times lacks as plain', async () => {
    const words = { ...mark, ...plain, kind: 'text', serif: true, size: 12 };

    await show({
      marks: [
        { ...words, text: 'Lusaka' },
        { ...words, id: 2, text: 'ŋoma' },
      ] as Mark[],
    });
    expect(screen.getByText('Lusaka')).toHaveStyle({
      fontFamily: '"Times New Roman", Times, serif',
    });
    expect(screen.getByText('ŋoma').style.fontFamily).toContain('Konza PDF');
  });

  it('shows each mark in its own color', async () => {
    await show({
      marks: [mark, { ...mark, id: 2, color: inks.red }] as Mark[],
    });
    const fills = [...document.querySelectorAll('svg path[fill]')].map((path) =>
      path.getAttribute('fill'),
    );

    expect(fills).toEqual(['rgb(0 0 0)', 'rgb(191.25 25.5 25.5)']);
  });

  it('goes through the pages that are left', async () => {
    const { view } = await show();
    const box = () => screen.getByRole('textbox', { name: 'Page' });
    const shown = () => vi.mocked(view.draw).mock.lastCall![1];

    expect(button('Previous page')).toBeDisabled();
    await userEvent.click(button('Next page'));
    await userEvent.click(button('Next page'));
    await waitFor(() => expect(shown()).toBe(4));
    expect(button('Next page')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Tick' })).toBeNull();

    await userEvent.clear(box());
    await userEvent.type(box(), '9{Enter}');
    expect(box()).toHaveValue('3');
    await userEvent.clear(box());
    await userEvent.type(box(), '1{Enter}');
    await waitFor(() => expect(shown()).toBe(1));
  });

  it('zooms', async () => {
    const { view } = await show();

    await userEvent.click(button('Zoom in'));
    expect(vi.mocked(view.draw).mock.lastCall![3]).toBe(1200);
    await userEvent.click(button('Zoom out'));
    expect(vi.mocked(view.draw).mock.lastCall![3]).toBe(600);
  });

  it('zooms in as far as a field needs', async () => {
    const field = { ...fields[0], height: 3 }; // 6 pixels

    const { view } = await show({
      values: {},
      view: { ...makeView(), fields: async () => [field] },
    });

    fireEvent.focus(screen.getByLabelText('Full name'));
    expect(vi.mocked(view.draw).mock.lastCall![3]).toBe(1800);
  });

  it('offers the fields of the form', async () => {
    const { view, onValue } = await show({ values: { agree: 'Yes' } });

    // Left out of the drawing, because the inputs show them
    expect(vi.mocked(view.draw).mock.lastCall![4]).toBe(false);
    expect(screen.getByLabelText('Full name')).toHaveValue('Old');
    expect(screen.getByLabelText('Number')).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Full name'), {
      target: { value: 'New' },
    });
    await userEvent.click(screen.getByLabelText('I agree'));
    await userEvent.click(screen.getByLabelText('Male'));
    await userEvent.selectOptions(screen.getByLabelText('City'), 'Ndola');
    expect(onValue.mock.calls).toEqual([
      ['name', 'New'],
      ['agree', ''],
      ['sex', 'M'],
      ['city', 'NDL'],
    ]);
  });

  it('draws the fields when it does not offer them', async () => {
    const { view } = await show();

    expect(vi.mocked(view.draw).mock.lastCall![4]).toBe(true);
    expect(view.fields).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Full name')).toBeNull();
  });
});
