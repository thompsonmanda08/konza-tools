import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, useState } from 'react';

import { PageMarker } from '@/components/pdf/page-marker';
import type { Field } from '@/lib/pdf-fields';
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
  const view = makeView();
  const onMarks = vi.fn();
  const onValue = vi.fn();

  function Screen() {
    const [marks, setMarks] = useState(props.marks ?? [mark]);
    const [page, setPage] = useState(1);
    const [selected, setSelected] = useState<number | null>(null);

    return (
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
        onMarks={(next, step) => {
          onMarks(next, step);
          setMarks(next);
        }}
        onPage={setPage}
        onSelect={setSelected}
      />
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

  it('moves, sizes and removes a mark with the keyboard', async () => {
    const { onMarks } = await show();
    const last = () => onMarks.mock.calls.at(-1)![0];

    await userEvent.click(button('Tick'));
    fireEvent.keyDown(button('Tick'), { key: 'ArrowRight' });
    expect(last()[0]).toMatchObject({ left: 101, top: 100 });
    fireEvent.keyDown(button('Tick'), { key: 'ArrowUp', shiftKey: true });
    expect(last()[0]).toMatchObject({ left: 101, top: 90 });

    fireEvent.change(screen.getByLabelText('Size'), {
      target: { value: '28' },
    });
    expect(last()[0].scale).toBe(2);
    await userEvent.click(button('Remove'));
    expect(last()).toEqual([]);
  });

  it('sizes text and pictures', async () => {
    const { onMarks } = await show({
      marks: [
        { ...mark, id: 2, kind: 'text', text: 'Hi', size: 12, spacing: 0 },
        {
          ...mark,
          id: 3,
          kind: 'picture',
          picture: new Blob(),
          width: 100,
          height: 50,
        },
      ] as Mark[],
    });
    const size = (value: string) =>
      fireEvent.change(screen.getByLabelText('Size'), { target: { value } });

    await userEvent.click(button('Hi'));
    size('20');
    await userEvent.click(button('Picture'));
    size('60');
    expect(onMarks.mock.calls.at(-1)![0]).toMatchObject([
      { size: 20 },
      { width: 60, height: 30 },
    ]);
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
