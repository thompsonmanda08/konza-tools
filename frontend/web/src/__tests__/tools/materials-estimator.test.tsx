import { PDFPage } from '@cantoo/pdf-lib';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import EstimatorPage from '@/app/(tools)/materials-estimator/page';
import { downloadBlob } from '@/lib/files';
import { drawList } from '@/tools/materials-estimator/draw-list';
import {
  estimate,
  type EstimateForm,
} from '@/tools/materials-estimator/estimate';

vi.mock('@/lib/files', async (original) => ({
  ...(await original<typeof import('@/lib/files')>()),
  downloadBlob: vi.fn(),
}));

const wall: EstimateForm = {
  job: 'wall',
  length: '10',
  height: '2.4',
  width: '',
  thickness: '',
  openings: '',
  block: '150',
  strength: '25',
  sides: '1',
};
const amounts = (form: Partial<EstimateForm>) =>
  estimate({ ...wall, ...form }).materials.map(({ amount }) => amount);

// The same examples are in docs/materials-estimator.md
describe('estimate', () => {
  it('a block wall', () => {
    // 24 m² is 300 blocks. Joints: 300 × 0.59 × 0.01 × 0.15 = 0.2655 m³
    expect(amounts({})).toEqual(['330', '2 bags of 50 kg', '0.4 m³']);
    expect(amounts({ openings: '4' })[0]).toBe('275');
  });

  it('thicker blocks need more mortar, not more blocks', () => {
    const thin = amounts({ length: '100', block: '100' });
    const thick = amounts({ length: '100', block: '200' });

    expect(thick[0]).toBe(thin[0]);
    expect(parseFloat(thick[1])).toBeGreaterThan(parseFloat(thin[1]));
  });

  it('is a little above the mortar table of a cement maker', () => {
    // Ohorongo: 1000 blocks 140 mm wide take 5.5 bags and 1.1 m³ of sand.
    // Ours are 150 mm wide, with 10% extra
    const [, bags, sand] = amounts({ length: '80', height: '1' });

    expect([bags, sand]).toEqual(['7 bags of 50 kg', '1.3 m³']);
  });

  it.each([
    ['15', ['20 bags of 50 kg', '2.9 m³', '2.9 m³']],
    ['25', ['26 bags of 50 kg', '2.7 m³', '2.7 m³']],
    ['30', ['37 bags of 50 kg', '2.6 m³', '2.6 m³']],
  ] as const)('a floor of %s MPa', (strength, expected) => {
    const floor = { job: 'concrete', width: '3.5', thickness: '100' } as const;

    expect(amounts({ ...floor, strength })).toEqual(expected);
  });

  it('plaster, on one side or both', () => {
    const job = { job: 'plaster', length: '40', height: '2.5' } as const;

    expect(amounts(job)).toEqual(['13 bags of 50 kg', '2.1 m³']);
    expect(estimate({ ...wall, ...job, sides: '2' }).title).toBe(
      'Plaster, 200 m²',
    );
  });

  it('gives whole bags and says wheelbarrows', () => {
    const small = estimate({ ...wall, length: '1', height: '1' }).materials;

    expect(small[0].amount).toBe('14');
    expect(small[1].amount).toBe('1 bag of 50 kg');
    expect(small[2].note).toBe('about 1 level wheelbarrow');
  });

  it.each([
    [{ length: '' }, 'Length'],
    [{ length: '0' }, 'Length'],
    [{ height: '-2' }, 'Height'],
    [{ height: '2,4' }, 'Height'],
    [{ length: '1001' }, 'Length'],
    [{ openings: 'x' }, 'Doors and windows:'],
    [{ openings: '24' }, 'larger than the wall'],
    [{ job: 'concrete', width: '2', thickness: '' }, 'Thickness'],
  ] as const)('refuses %o', (change, message) => {
    expect(() => estimate({ ...wall, ...change })).toThrow(message);
  });
});

it('drawList writes the amounts and the warning', async () => {
  const drawText = vi.spyOn(PDFPage.prototype, 'drawText');

  expect((await drawList(estimate(wall))).type).toBe('application/pdf');
  const words = drawText.mock.calls.map(([text]) => text);

  expect(words).toContain('Blocks: 330');
  expect(words).toContain('Cement: 2 bags of 50 kg');
  expect(words.join(' ')).toContain('This is an estimate.');
});

describe('the screen', () => {
  const type = (label: RegExp, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const make = () =>
    userEvent.click(
      screen.getByRole('button', { name: 'Work out the materials' }),
    );

  it('works out each kind of job', async () => {
    render(<EstimatorPage />);
    type(/Length/, '10');
    type(/Height/, '2.4');
    await make();
    expect(await screen.findByText('330')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Download materials.pdf' }),
    );
    expect(downloadBlob).toHaveBeenCalled();

    await userEvent.click(screen.getByRole('radio', { name: '8 inch' }));
    expect(screen.queryByText('330')).toBeNull();

    await userEvent.click(screen.getByRole('radio', { name: 'Concrete' }));
    type(/Width/, '3.5');
    type(/Thickness/, '100');
    await userEvent.click(screen.getByRole('radio', { name: '30 MPa' }));
    expect(screen.getByText(/An engineer must/)).toBeInTheDocument();
    await make();
    expect(await screen.findByText('37 bags of 50 kg')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Plaster' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Both sides' }));
    type(/Doors/, '99');
    await make();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'larger than the wall',
    );
  });

  it('hides the amounts until they are paid for', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://api.test');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ amount: '5.00' })),
    );
    render(<EstimatorPage />);
    type(/Length/, '10');
    type(/Height/, '2.4');
    await make();
    expect(await screen.findByText('Block wall, 24 m²')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Download' }));
    expect(
      await screen.findByLabelText(/Mobile money number/),
    ).toBeInTheDocument();
    expect(screen.queryByText('330')).toBeNull();
  });
});
