import { cn } from '@/lib/utils';

/** A bar of steps. Each part is a button, so any step can be opened. */
export function StepBar<Step extends string>({
  steps,
  names,
  current,
  isDone,
  onGo,
}: {
  steps: Step[];
  names: Record<Step, string>;
  current: Step;
  isDone: (step: Step) => boolean;
  onGo: (step: Step) => void;
}) {
  return (
    <nav aria-label="Steps">
      <ol className="flex gap-1">
        {steps.map((step) => (
          <li key={step} className="flex-1">
            <button
              aria-current={step === current ? 'step' : undefined}
              aria-label={`${names[step]}${isDone(step) ? ', filled in' : ''}`}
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
