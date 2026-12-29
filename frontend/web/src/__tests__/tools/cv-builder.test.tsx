import { PDFDocument, PDFPage } from '@cantoo/pdf-lib';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import CvPage from '@/app/(tools)/cv-builder/page';
import { downloadBlob } from '@/lib/files';
import {
  type CvForm,
  drawCv,
  listLines,
  type Look,
} from '@/tools/cv-builder/draw-cv';

vi.mock('@/lib/files', async (original) => ({
  ...(await original<typeof import('@/lib/files')>()),
  downloadBlob: vi.fn(),
}));

const blank = { title: '', place: '', dates: '', details: '' };
const form: CvForm = {
  kind: 'cv',
  look: 'classic',
  name: 'Mary Banda',
  phone: '0971234567',
  email: 'mary@example.com',
  address: 'Kitwe',
  about: 'A careful worker.',
  work: [
    {
      title: 'Shop assistant',
      place: 'Mwansa Hardware',
      dates: '2022 to now',
      details: '- Served customers\n• Counted stock',
    },
    blank,
  ],
  education: [blank],
  skills: 'Driving',
  languages: 'English, Bemba',
  references: 'Mr Phiri, 0961000000',
  reader: '',
  company: 'Zed Foods\nNdola',
  job: 'Cashier',
  letter: 'First part.\n\nSecond part.',
};

async function draw(change: Partial<CvForm> = {}) {
  const drawText = vi.spyOn(PDFPage.prototype, 'drawText');

  drawText.mockClear();
  const { blob, pages } = await drawCv({ ...form, ...change });

  expect(
    (await PDFDocument.load(await blob.arrayBuffer())).getPageCount(),
  ).toBe(pages);

  return {
    pages,
    words: drawText.mock.calls.map(([text]) => text),
    placed: drawText.mock.calls.map(([text, options]) => ({
      text,
      x: options!.x!,
      y: options!.y!,
    })),
  };
}

it('listLines takes off bullets but keeps numbers', () => {
  expect(listLines('• one\n\n  - two\n*three\n-5 degrees\n3 years')).toEqual([
    'one',
    'two',
    'three',
    '-5 degrees',
    '3 years',
  ]);
});

describe('drawCv', () => {
  it.each<Look>(['classic', 'modern', 'compact'])(
    'writes the filled parts in the %s style',
    async (look) => {
      const { words, pages } = await draw({ look });

      expect(pages).toBe(1);
      for (const text of [
        'Mary Banda',
        'Kitwe · 0971234567 · mary@example.com',
        'A careful worker.',
        'Work experience',
        'Shop assistant',
        'Mwansa Hardware',
        '2022 to now',
        'Served customers',
        'Counted stock',
        'Skills',
        'English, Bemba',
        'Mr Phiri, 0961000000',
      ]) {
        expect(words).toContain(text);
      }
      expect(words).not.toContain('Education and training');
      expect(words.join()).not.toContain('Cashier');
    },
  );

  it('gives dates a line of their own when there is no title', async () => {
    const { placed } = await draw({
      work: [{ ...blank, dates: '2020', details: 'Farmed maize' }],
    });
    const at = (text: string) => placed.find((item) => item.text === text)!.y;

    expect(at('2020')).toBeGreaterThan(at('Farmed maize'));
  });

  it('keeps long text on the page and above the page number', async () => {
    const entry = {
      title: 'Manager '.repeat(15),
      place: 'Company '.repeat(15),
      dates: 'January 2020 to December 2024',
      details: `${'word '.repeat(60)}\n${'x'.repeat(300)}`,
    };
    const { pages, words, placed } = await draw({
      work: Array(8).fill(entry),
      references: 'line\n'.repeat(80),
    });

    expect(pages).toBeGreaterThan(2);
    expect(words).toContain(`Page 1 of ${pages}`);
    const content = placed.filter(({ text }) => !/^Page \d/.test(text));

    expect(Math.min(...content.map(({ y }) => y))).toBeGreaterThanOrEqual(64);
    expect(Math.min(...content.map(({ x }) => x))).toBeGreaterThanOrEqual(56);
  });

  it('writes a letter with a greeting and an ending that match', async () => {
    const unknown = (await draw({ kind: 'letter' })).words;

    expect(unknown).toContain('Dear Sir or Madam,');
    expect(unknown).toContain('Yours faithfully,');
    expect(unknown).toContain('Application for the position of Cashier');
    expect(unknown).toContain('Second part.');
    expect(unknown).toContain('Ndola');
    expect(unknown).not.toContain('Shop assistant');

    const known = (await draw({ kind: 'letter', reader: 'Mrs Phiri' })).words;

    expect(known).toContain('Dear Mrs Phiri,');
    expect(known).toContain('Yours sincerely,');
  });

  it('says what to fix', async () => {
    const empty = { work: [blank], about: ' ', skills: '' };

    await expect(draw(empty)).rejects.toThrow('Add your work');
    await expect(draw({ about: 'Hi 😀' })).rejects.toThrow('😀');
    // Text that is not in this document does not stop it
    await expect(draw({ letter: '😀' })).resolves.toBeDefined();
    // Word's bullets and invisible characters are fine
    await expect(
      draw({ skills: '\uF0B7 Driving\n▪ Coo\u200Bking' }),
    ).resolves.toBeDefined();
  });
});

/** Opens a step from the bar of steps. */
const goTo = (step: string) =>
  userEvent.click(
    screen.getByRole('button', { name: new RegExp(`^${step}(, filled in)?$`) }),
  );

describe('the screen', () => {
  const type = (name: string, value: string) =>
    fireEvent.change(document.getElementById(name)!, { target: { value } });
  const click = (name: string) =>
    userEvent.click(screen.getByRole('button', { name }));
  const asksBeforeLeaving = () => {
    const event = new Event('beforeunload', { cancelable: true });

    window.dispatchEvent(event);

    return event.defaultPrevented;
  };

  it('makes a CV, then a letter with the same details, and saves nothing', async () => {
    render(<CvPage />);
    expect(asksBeforeLeaving()).toBe(false);
    await click('Next: About you');
    expect(screen.getByRole('heading', { name: 'About you' })).toHaveFocus();
    type('name', 'Mary Banda');
    type('phone', '0971234567');
    expect(asksBeforeLeaving()).toBe(true);

    await goTo('Make it');
    expect(screen.getByText('Mary Banda, 0971234567')).toBeInTheDocument();
    await click('Make the CV');
    expect(await screen.findByRole('alert')).toHaveTextContent('Add your work');

    await click('Change Work');
    await click('Add a job');
    type('work-2-title', 'Driver');
    await click('Remove job 1');
    expect(screen.getByLabelText('Job title')).toHaveValue('Driver');
    await click('Next: Education');
    type('education-1-title', 'Grade 12');
    await goTo('Start');
    await userEvent.click(screen.getByRole('radio', { name: 'Modern' }));
    await goTo('Make it');
    expect(screen.getByText('1 job')).toBeInTheDocument();
    await click('Make the CV');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Download cv-Mary-Banda.pdf' }),
    );
    expect(downloadBlob).toHaveBeenCalledWith(
      expect.any(Blob),
      'cv-Mary-Banda.pdf',
    );

    await goTo('Start');
    await userEvent.click(screen.getByRole('radio', { name: 'Cover letter' }));
    expect(screen.queryByRole('button', { name: 'Work' })).toBeNull();
    await goTo('About you');
    expect(screen.getByLabelText(/Full name/)).toHaveValue('Mary Banda');
    await goTo('The job');
    type('job', 'Cashier');
    await goTo('Make it');
    await click('Make the letter');
    // The letter is still empty, so its step opens
    expect(screen.getByRole('heading', { name: 'Letter' })).toBeInTheDocument();
    type('letter', 'I can start on Monday.');
    await goTo('Make it');
    expect(screen.queryByRole('button', { name: /Download/ })).toBeNull();
    await click('Make the letter');
    expect(
      await screen.findByRole('button', {
        name: 'Download cover-letter-Mary-Banda.pdf',
      }),
    ).toBeInTheDocument();
    expect(localStorage).toHaveLength(0);
  });

  it('opens the step with a missing name before it makes anything', async () => {
    render(<CvPage />);
    await goTo('Make it');
    await click('Make the CV');
    expect(screen.getByRole('heading', { name: 'About you' })).toHaveFocus();
    await click('Back');
    expect(screen.getByRole('heading', { name: 'Start' })).toBeInTheDocument();
  });
});

describe('writing help', () => {
  const box = (name: string) =>
    document.getElementById(name) as HTMLTextAreaElement;
  const type = (name: string, value: string) =>
    fireEvent.change(box(name), { target: { value } });
  const click = (name: string) =>
    userEvent.click(screen.getByRole('button', { name }));
  const answer = (status: number, body: unknown) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(body), { status })),
    );
  const sent = () =>
    JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string);

  beforeEach(() => vi.stubEnv('NEXT_PUBLIC_WRITER_URL', 'https://api.example'));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('is not shown without a server', () => {
    vi.stubEnv('NEXT_PUBLIC_WRITER_URL', '');
    render(<CvPage />);
    expect(screen.queryByRole('button', { name: 'Fit to a job' })).toBeNull();
  });

  it('changes the words, and puts the old ones back', async () => {
    answer(200, {
      about: 'New about',
      work: [{ number: 2, details: 'New details' }],
    });
    render(<CvPage />);
    await goTo('About you');
    type('name', 'Mary Banda');
    type('phone', '0971234567');
    type('about', 'Old about');
    await goTo('Skills');
    type('references', 'Mr Phiri');
    type('skills', 'Driving');
    await goTo('Work');
    type('work-1-details', 'First job');
    await click('Add a job');
    type('work-2-title', 'Driver');
    type('work-2-details', 'Old details');
    await goTo('Fit to a job');
    expect(
      screen.getByRole('button', { name: 'Fit my CV to this job' }),
    ).toBeDisabled();
    type('ad', 'Cashier wanted');
    await click('Fit my CV to this job');

    expect(await screen.findByText(/read every line/)).toBeInTheDocument();
    expect(sent()).toMatchObject({ kind: 'cv', ad: 'Cashier wanted' });
    expect(JSON.stringify(sent())).not.toMatch(/Mary|097|Phiri/);
    expect(screen.queryByRole('button', { name: 'Read Skills' })).toBeNull();
    await click('Read Work');
    expect(box('work-1-details')).toHaveValue('First job');
    expect(box('work-2-details')).toHaveValue('New details');
    await goTo('About you');
    expect(box('about')).toHaveValue('New about');

    // Text typed after the change stays
    await goTo('Skills');
    type('skills', 'Driving, cooking');
    await goTo('Fit to a job');
    expect(box('ad')).toHaveValue('Cashier wanted');
    await click('Put my own words back');
    expect(screen.queryByText(/read every line/)).toBeNull();
    await goTo('About you');
    expect(box('about')).toHaveValue('Old about');
    await goTo('Work');
    expect(box('work-2-details')).toHaveValue('Old details');
    await goTo('Skills');
    expect(box('skills')).toHaveValue('Driving, cooking');
  });

  it('cannot put words back after a job is removed', async () => {
    answer(200, { work: [{ number: 1, details: 'New' }] });
    render(<CvPage />);
    await goTo('Work');
    await click('Add a job');
    await goTo('Fit to a job');
    type('ad', 'Cashier');
    await click('Fit my CV to this job');
    await screen.findByText(/read every line/);
    await click('Read Work');
    await click('Remove job 1');
    await goTo('Fit to a job');
    expect(
      screen.queryByRole('button', { name: 'Put my own words back' }),
    ).toBeNull();
  });

  it('writes a letter', async () => {
    answer(200, { letter: 'I would like this job.' });
    render(<CvPage />);
    await userEvent.click(screen.getByRole('radio', { name: 'Cover letter' }));
    await goTo('The job');
    type('reader', 'Mrs Phiri');
    type('job', 'Cashier');
    await goTo('Letter');
    type('letter', 'my notes');
    await goTo('Fit to a job');
    type('ad', 'Cashier wanted');
    await click('Write the letter for this job');
    await screen.findByText(/read every line/);
    await click('Read Letter');
    expect(box('letter')).toHaveValue('I would like this job.');
    expect(sent()).toMatchObject({ job: 'Cashier', letter: 'my notes' });
    expect(JSON.stringify(sent())).not.toContain('Phiri');
  });

  it.each([
    [400, { error: 'Add your work first.' }, 'Add your work first.'],
    [500, 'broken', 'Could not write the text'],
  ])('keeps the words when it fails with %i', async (status, body, says) => {
    answer(status, body);
    render(<CvPage />);
    await goTo('About you');
    type('about', 'Old about');
    await goTo('Fit to a job');
    type('ad', 'Cashier');
    await click('Fit my CV to this job');
    expect(await screen.findByRole('alert')).toHaveTextContent(says);
    await goTo('About you');
    expect(box('about')).toHaveValue('Old about');
  });
});
