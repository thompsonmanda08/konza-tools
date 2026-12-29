'use client';

import { ArrowLeft, Plus } from 'lucide-react';
import {
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';

import { ChoicePicker } from '@/components/tools/choice-picker';
import { ErrorMessage } from '@/components/tools/error-message';
import { type PdfOutput, PdfResult } from '@/components/tools/pdf-result';
import { StepBar } from '@/components/tools/step-bar';
import { ToolPage } from '@/components/tools/tool-page';
import { Working } from '@/components/tools/working';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormProblem } from '@/lib/pdf-text';

import { type CvForm, drawCv, type Entry } from './draw-cv';
import { LookPicker, type StepId, stepNames, stepsFor } from './steps';
import {
  applyDraft,
  type Draft,
  wordsBefore,
  writeDraft,
  writerOn,
} from './write-draft';

const kinds: { value: CvForm['kind']; label: string }[] = [
  { value: 'cv', label: 'CV' },
  { value: 'letter', label: 'Cover letter' },
];

const emptyEntry: Entry = { title: '', place: '', dates: '', details: '' };

const emptyForm: CvForm = {
  kind: 'cv',
  look: 'classic',
  name: '',
  phone: '',
  email: '',
  address: '',
  about: '',
  work: [emptyEntry],
  education: [emptyEntry],
  skills: '',
  languages: '',
  references: '',
  reader: '',
  company: '',
  job: '',
  letter: '',
};

const isFilled = (entry: Entry) => Object.values(entry).some((v) => v.trim());

const count = (entries: Entry[], one: string) => {
  const filled = entries.filter(isFilled).length;

  return filled ? `${filled} ${one}${filled > 1 ? 's' : ''}` : 'None';
};

type EntryField = { label: string; placeholder?: string };

/** Jobs or courses: the same four fields, as many times as needed. */
function EntryList({
  id,
  one,
  title,
  place,
  details,
  entries,
  onChange,
}: {
  id: string;
  /** What one entry is called, such as "job". */
  one: string;
  title: EntryField;
  place: EntryField;
  details: EntryField;
  entries: Entry[];
  onChange: (entries: Entry[]) => void;
}) {
  const field = (index: number, key: keyof Entry) => ({
    name: `${id}-${index + 1}-${key}`,
    value: entries[index][key],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(
        entries.map((entry, i) =>
          i === index ? { ...entry, [key]: event.target.value } : entry,
        ),
      ),
  });
  const name = one[0].toUpperCase() + one.slice(1);

  return (
    <div className="space-y-3">
      <ol className="space-y-3">
        {entries.map((_, index) => (
          <li
            key={index}
            aria-label={`${name} ${index + 1}`}
            className="space-y-3 rounded-2xl bg-gray-100 p-3"
          >
            {entries.length > 1 && (
              <h3 className="px-1 text-lg font-medium">
                {name} {index + 1}
              </h3>
            )}
            <Input
              {...title}
              autoComplete="off"
              maxLength={120}
              {...field(index, 'title')}
            />
            <Input
              {...place}
              autoComplete="off"
              maxLength={120}
              {...field(index, 'place')}
            />
            <Input
              autoComplete="off"
              label="Dates"
              maxLength={40}
              placeholder="2022 to now"
              {...field(index, 'dates')}
            />
            <Textarea
              {...details}
              maxLength={1500}
              {...field(index, 'details')}
            />
            {entries.length > 1 && (
              <Button
                className="w-full"
                variant="ghost"
                onClick={() => onChange(entries.filter((_, i) => i !== index))}
              >
                Remove {one} {index + 1}
              </Button>
            )}
          </li>
        ))}
      </ol>
      <Button
        className="w-full gap-2"
        variant="outline"
        onClick={() => onChange([...entries, emptyEntry])}
      >
        <Plus aria-hidden className="size-5" />
        Add a {one}
      </Button>
    </div>
  );
}

/** Which steps a draft changed, so the user can read them. */
const changedSteps = (draft: Draft): StepId[] =>
  (
    [
      [draft.about, 'you'],
      [draft.work?.length, 'work'],
      [draft.skills, 'more'],
      [draft.letter, 'letter'],
    ] as const
  )
    .filter(([changed]) => changed)
    .map(([, step]) => step);

/** Words the form for a job advert. The user checks the result in its step. */
function WritingHelp({
  ad,
  isLetter,
  isWriting,
  changed,
  onAdChange,
  onWrite,
  onUndo,
  onGo,
}: {
  ad: string;
  isLetter: boolean;
  isWriting: boolean;
  /** The steps with new words. Only there after the words were changed. */
  changed: StepId[] | null;
  onAdChange: (ad: string) => void;
  onWrite: () => void;
  onUndo: () => void;
  onGo: (step: StepId) => void;
}) {
  return (
    <div className="space-y-4">
      <Textarea
        label="Job advert"
        maxLength={6000}
        name="ad"
        rows={6}
        value={ad}
        onChange={(event) => onAdChange(event.target.value)}
      />
      <p className="text-sm text-gray-600">
        When you press the button, we send the advert and your work, education,
        skills, languages{isLetter ? ', letter, job, company' : ''} and words
        about you to Anthropic, the AI company that does the writing. We do not
        send your name, phone, email, address or references. We do not save any
        of it.
      </p>
      <Button
        className="w-full"
        isDisabled={!ad.trim()}
        variant="outline"
        onClick={onWrite}
      >
        {isWriting ? (
          <Working>Up to a minute.</Working>
        ) : isLetter ? (
          'Write the letter for this job'
        ) : (
          'Fit my CV to this job'
        )}
      </Button>
      <div role="status">
        {changed && (
          <div className="animate-rise space-y-3 rounded-2xl bg-field-cyan p-4">
            <p className="font-medium">
              We changed your words. AI makes mistakes: read every line, and
              take out anything that is not true.
            </p>
            <div className="flex flex-wrap gap-2">
              {changed.map((step) => (
                <Button
                  key={step}
                  size="sm"
                  variant="outline"
                  onClick={() => onGo(step)}
                >
                  Read {stepNames[step]}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
      {changed && (
        <Button className="w-full" variant="ghost" onClick={onUndo}>
          Put my own words back
        </Button>
      )}
    </div>
  );
}

/** One line of the last step: a step, what is in it, and a way back to it. */
function CheckRow({
  step,
  summary,
  onGo,
}: {
  step: StepId;
  summary: string;
  onGo: (step: StepId) => void;
}) {
  return (
    <li className="flex items-center gap-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{stepNames[step]}</p>
        <p className="text-sm wrap-anywhere text-gray-600">{summary}</p>
      </div>
      <Button
        aria-label={`Change ${stepNames[step]}`}
        size="sm"
        variant="ghost"
        onClick={() => onGo(step)}
      >
        Change
      </Button>
    </li>
  );
}

export function CvBuilder() {
  const [form, setForm] = useState(emptyForm);
  const [step, setStep] = useState<StepId>('start');
  const [output, setOutput] = useState<PdfOutput | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'pdf' | 'words' | null>(null);
  const [ad, setAd] = useState('');
  const [before, setBefore] = useState<Draft | null>(null);
  const [changed, setChanged] = useState<StepId[] | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const isFirstStep = useRef(true);
  // A required box was empty: point at it once its step shows
  const shouldCheck = useRef(false);
  const isLetter = form.kind === 'letter';
  const isTouched = form !== emptyForm;
  const steps = stepsFor(form.kind, writerOn());
  const at = steps.indexOf(step);
  const next = steps[at + 1];

  // Nothing is saved, so ask before a long form is lost
  useEffect(() => {
    if (!isTouched) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();

    window.addEventListener('beforeunload', ask);

    return () => window.removeEventListener('beforeunload', ask);
  }, [isTouched]);

  // A new step is read out from its heading, and starts at the top
  useEffect(() => {
    if (isFirstStep.current) {
      isFirstStep.current = false;

      return;
    }
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start' });
    if (shouldCheck.current) formRef.current?.reportValidity();
    shouldCheck.current = false;
  }, [step]);

  const change = (nextForm: Partial<CvForm>) => {
    setForm((previous) => ({ ...previous, ...nextForm }));
    setOutput(null);
    setError('');
    // The old words go back by the place of a job, so not after jobs move
    if (
      nextForm.kind ||
      (nextForm.work && nextForm.work.length !== form.work.length)
    ) {
      setBefore(null);
      setChanged(null);
    }
  };
  const field = (
    key: Exclude<keyof CvForm, 'kind' | 'look' | 'work' | 'education'>,
  ) => ({
    name: key,
    value: form[key],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      change({ [key]: event.target.value }),
  });

  const go = (to: StepId) => {
    setError('');
    setStep(to);
  };
  const goNext = () => {
    if (next && formRef.current?.reportValidity() !== false) go(next);
  };

  /** The first step with a required box left empty. */
  const missing = (): StepId | null => {
    if (!form.name.trim() || !form.phone.trim()) return 'you';
    if (isLetter && !form.job.trim()) return 'job';
    if (isLetter && !form.letter.trim()) return 'letter';

    return null;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    // Enter in a box moves on, as the Next button does
    if (step !== 'make') return goNext();
    const empty = missing();

    if (empty) {
      shouldCheck.current = true;
      go(empty);

      return;
    }
    setOutput(null);
    setError('');
    setBusy('pdf');
    try {
      const result = await drawCv(form);
      const name = form.name.trim().replace(/[^\p{L}\p{N}]+/gu, '-');

      setOutput({
        ...result,
        name: `${isLetter ? 'cover-letter' : 'cv'}-${name}.pdf`,
      });
    } catch (reason) {
      setError(
        reason instanceof FormProblem
          ? reason.message
          : 'Could not make the PDF. Check your connection and try again.',
      );
    }
    setBusy(null);
  };

  const handleWrite = async () => {
    setOutput(null);
    setError('');
    setBefore(null);
    setChanged(null);
    setBusy('words');
    try {
      const draft = await writeDraft(form, ad);

      setForm(applyDraft(form, draft));
      setBefore(wordsBefore(form, draft));
      setChanged(changedSteps(draft));
    } catch (reason) {
      setError(
        reason instanceof FormProblem
          ? reason.message
          : 'Could not write the text. Check your connection and try again. Your own words are still here.',
      );
    }
    setBusy(null);
  };

  const isDone = (id: StepId): boolean =>
    ({
      start: step !== 'start',
      you: Boolean(form.name.trim() && form.phone.trim()),
      work: form.work.some(isFilled),
      education: form.education.some(isFilled),
      more: Boolean((form.skills + form.languages + form.references).trim()),
      job: Boolean(form.job.trim()),
      letter: Boolean(form.letter.trim()),
      fit: changed !== null,
      make: output !== null,
    })[id];

  const hints: Record<StepId, string> = {
    start:
      'We do not save what you type. If you close this page, you have to type it again.',
    you: 'How an employer can reach you.',
    work: 'Start with the newest. Leave it empty if you have none.',
    education: 'Start with the newest. Leave it empty if you have none.',
    more: 'What you can do, and who can speak for you.',
    job: 'The job you want, and who the letter goes to.',
    letter:
      'Write it in your own words. We add the date, the greeting and the ending.',
    fit: isLetter
      ? 'If you like, paste the job advert. AI writes the letter from your notes and your CV details.'
      : 'If you like, paste the job advert. AI rewrites your own words to suit it. Job titles, employers and dates stay as they are.',
    make: 'Check what you filled in, then make the PDF.',
  };

  const filledNames = (pairs: [string, string][]) =>
    pairs
      .filter(([value]) => value.trim())
      .map(([, label]) => label)
      .join(', ') || 'None';

  const summaries: Partial<Record<StepId, string>> = {
    start: `${isLetter ? 'Cover letter' : 'CV'}, ${form.look} style`,
    you:
      [form.name, form.phone].filter((v) => v.trim()).join(', ') ||
      'Not filled in',
    work: count(form.work, 'job'),
    education: count(form.education, 'course'),
    more: filledNames([
      [form.skills, 'Skills'],
      [form.languages, 'Languages'],
      [form.references, 'References'],
    ]),
    job: form.job.trim() || 'Not filled in',
    letter: form.letter.trim()
      ? `${form.letter.trim().split(/\s+/).length} words`
      : 'Not filled in',
  };

  const body: Record<StepId, () => ReactNode> = {
    start: () => (
      <>
        <ChoicePicker
          legend="What do you need?"
          name="kind"
          options={kinds}
          value={form.kind}
          onChange={(kind) => change({ kind })}
        />
        <LookPicker value={form.look} onChange={(look) => change({ look })} />
      </>
    ),
    you: () => (
      <>
        <Input
          required
          autoComplete="name"
          label="Full name"
          maxLength={80}
          {...field('name')}
        />
        <Input
          required
          autoComplete="tel"
          inputMode="tel"
          label="Phone"
          maxLength={40}
          {...field('phone')}
        />
        <Input
          autoComplete="email"
          label="Email"
          maxLength={100}
          type="email"
          {...field('email')}
        />
        <Input
          autoComplete="street-address"
          label="Address or town"
          maxLength={150}
          {...field('address')}
        />
        {!isLetter && (
          <Textarea
            label="A few words about you"
            maxLength={800}
            placeholder="Such as: a careful driver with 5 years of experience"
            {...field('about')}
          />
        )}
      </>
    ),
    work: () => (
      <EntryList
        details={{
          label: 'What you did, one per line',
          placeholder: 'Served customers',
        }}
        entries={form.work}
        id="work"
        one="job"
        place={{ label: 'Employer', placeholder: 'Company, town' }}
        title={{ label: 'Job title', placeholder: 'Shop assistant' }}
        onChange={(work) => change({ work })}
      />
    ),
    education: () => (
      <EntryList
        details={{ label: 'Results, one per line', placeholder: 'Merit' }}
        entries={form.education}
        id="education"
        one="course"
        place={{ label: 'School or college' }}
        title={{
          label: 'Certificate or course',
          placeholder: 'Grade 12 Certificate',
        }}
        onChange={(education) => change({ education })}
      />
    ),
    more: () => (
      <>
        <Textarea
          label="Skills, one per line"
          maxLength={1000}
          {...field('skills')}
        />
        <Input
          autoComplete="off"
          label="Languages"
          maxLength={150}
          placeholder="English, Bemba, Nyanja"
          {...field('languages')}
        />
        <Textarea
          label="References"
          maxLength={800}
          placeholder="Name, job and phone number. Ask them first."
          {...field('references')}
        />
      </>
    ),
    job: () => (
      <>
        <Input
          required
          autoComplete="off"
          label="Job you want"
          maxLength={120}
          {...field('job')}
        />
        <Input
          autoComplete="off"
          label="Who reads it, if you know"
          maxLength={80}
          placeholder="Mrs Phiri"
          {...field('reader')}
        />
        <Textarea
          label="Company and its address"
          maxLength={300}
          {...field('company')}
        />
      </>
    ),
    letter: () => (
      <Textarea
        required
        label="Your letter"
        maxLength={5000}
        placeholder="Why you want this job, what you have done before, and when you can start"
        rows={12}
        {...field('letter')}
      />
    ),
    fit: () => (
      <WritingHelp
        ad={ad}
        changed={changed}
        isLetter={isLetter}
        isWriting={busy === 'words'}
        onAdChange={setAd}
        onGo={go}
        onUndo={() => {
          if (before) change(applyDraft(form, before));
          setBefore(null);
          setChanged(null);
        }}
        onWrite={handleWrite}
      />
    ),
    make: () => (
      <ul className="divide-y">
        {steps
          .filter((id) => summaries[id])
          .map((id) => (
            <CheckRow key={id} step={id} summary={summaries[id]!} onGo={go} />
          ))}
      </ul>
    ),
  };

  return (
    <ToolPage id="cv-builder">
      <form ref={formRef} onSubmit={handleSubmit}>
        <fieldset className="space-y-4" disabled={busy !== null}>
          <StepBar
            current={step}
            isDone={isDone}
            names={stepNames}
            steps={steps}
            onGo={go}
          />

          <Card className="space-y-5 rounded-4xl p-4 sm:p-6">
            <div className="space-y-1">
              <p className="text-sm text-gray-600">
                {at + 1} of {steps.length}
              </p>
              <h2
                ref={heading}
                className="scroll-mt-20 text-2xl leading-tight font-medium outline-none sm:text-3xl"
                tabIndex={-1}
              >
                {step === 'make'
                  ? isLetter
                    ? 'Make the letter'
                    : 'Make the CV'
                  : stepNames[step]}
              </h2>
              <p className="text-sm text-gray-600">{hints[step]}</p>
            </div>

            <div key={step} className="animate-rise space-y-4">
              {body[step]()}
            </div>
          </Card>

          <div className="flex gap-2">
            {at > 0 && (
              <Button
                aria-label="Back"
                className="w-14 px-0"
                variant="outline"
                onClick={() => go(steps[at - 1])}
              >
                <ArrowLeft aria-hidden className="size-5" />
              </Button>
            )}
            {step === 'make' ? (
              <Button className="flex-1" type="submit">
                {busy === 'pdf' ? (
                  <Working />
                ) : isLetter ? (
                  'Make the letter'
                ) : (
                  'Make the CV'
                )}
              </Button>
            ) : (
              <Button className="flex-1" type="submit">
                Next: {stepNames[next]}
              </Button>
            )}
          </div>
        </fieldset>
      </form>
      {error && <ErrorMessage>{error}</ErrorMessage>}
      {step === 'make' && output && <PdfResult output={output} />}
    </ToolPage>
  );
}
