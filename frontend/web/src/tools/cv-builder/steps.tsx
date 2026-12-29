import { Check } from 'lucide-react';

import { cn } from '@/lib/utils';

import type { CvForm, Look } from './draw-cv';

export type StepId =
  | 'start'
  | 'you'
  | 'work'
  | 'education'
  | 'more'
  | 'job'
  | 'letter'
  | 'fit'
  | 'make';

export const stepNames: Record<StepId, string> = {
  start: 'Start',
  you: 'About you',
  work: 'Work',
  education: 'Education',
  more: 'Skills',
  job: 'The job',
  letter: 'Letter',
  fit: 'Fit to a job',
  make: 'Make it',
};

/** The steps of a CV or a letter. Writing help is a step only when it is on. */
export const stepsFor = (kind: CvForm['kind'], withHelp: boolean): StepId[] => [
  'start',
  'you',
  ...(kind === 'letter'
    ? (['job', 'letter'] as const)
    : (['work', 'education', 'more'] as const)),
  ...(withHelp ? (['fit'] as const) : []),
  'make',
];

/** A bar of steps. Each part is a button, so any step can be opened. */
export function StepBar({
  steps,
  current,
  isDone,
  onGo,
}: {
  steps: StepId[];
  current: StepId;
  isDone: (step: StepId) => boolean;
  onGo: (step: StepId) => void;
}) {
  return (
    <nav aria-label="Steps">
      <ol className="flex gap-1">
        {steps.map((step) => (
          <li key={step} className="flex-1">
            <button
              aria-current={step === current ? 'step' : undefined}
              aria-label={`${stepNames[step]}${isDone(step) ? ', filled in' : ''}`}
              className="group flex h-11 w-full items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              type="button"
              onClick={() => onGo(step)}
            >
              <span
                className={cn(
                  'h-2 w-full rounded-full bg-gray-200 transition-colors group-hover:bg-gray-400',
                  isDone(step) && 'bg-cyan group-hover:bg-cyan',
                  step === current && 'bg-gray-900 group-hover:bg-gray-900',
                )}
              />
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

const looks: { value: Look; label: string }[] = [
  { value: 'classic', label: 'Classic' },
  { value: 'modern', label: 'Modern' },
  { value: 'compact', label: 'Compact' },
];

/** A small drawing of the page in one style. */
function LookDrawing({ look }: { look: Look }) {
  const lines = look === 'compact' ? 6 : 4;
  const heading = look === 'modern' ? 'bg-accent' : 'bg-gray-900';

  return (
    <span
      aria-hidden
      className={cn(
        'flex aspect-[4/5] w-full flex-col gap-1.5 overflow-hidden rounded-lg bg-white p-2 sm:p-2.5 [&_span]:shrink-0',
        look === 'compact' && 'gap-1',
      )}
    >
      <span
        className={cn(
          'h-2 w-3/5 rounded-full',
          heading,
          look === 'classic' && 'mx-auto',
        )}
      />
      <span
        className={cn(
          'h-1 w-4/5 rounded-full bg-gray-300',
          look === 'classic' && 'mx-auto',
        )}
      />
      {[0, 1].map((part) => (
        <span key={part} className="mt-1.5 flex flex-col gap-1">
          <span className={cn('h-1.5 w-2/5 rounded-full', heading)} />
          {Array.from({ length: lines - 2 }, (_, line) => (
            <span
              key={line}
              className={cn(
                'h-1 rounded-full bg-gray-300',
                line % 2 ? 'w-3/4' : 'w-full',
              )}
            />
          ))}
        </span>
      ))}
    </span>
  );
}

/** The three styles, each shown as a small page. */
export function LookPicker({
  value: chosen,
  onChange,
}: {
  value: Look;
  onChange: (look: Look) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">Style</legend>
      <div className="grid grid-cols-3 gap-2 sm:max-w-md">
        {looks.map(({ value, label }) => (
          <label
            key={value}
            className="relative flex cursor-pointer flex-col gap-2 rounded-2xl border-2 border-control bg-gray-100 p-2 transition-colors hover:border-gray-500 has-checked:border-gray-900 has-checked:bg-field-cyan has-focus-visible:ring-3 has-focus-visible:ring-accent has-focus-visible:ring-offset-2"
          >
            <input
              checked={chosen === value}
              className="sr-only"
              name="look"
              type="radio"
              value={value}
              onChange={() => onChange(value)}
            />
            <LookDrawing look={value} />
            <span className="flex items-center justify-between gap-1 px-0.5 font-semibold">
              {label}
              {chosen === value && (
                <Check aria-hidden className="size-4 shrink-0" />
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
