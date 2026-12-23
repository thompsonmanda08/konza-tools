import { ChevronDown } from 'lucide-react';

import { StructuredData } from '@/components/tools/structured-data';
import { paymentsOn, siteUrl } from '@/lib/site';
import { guides } from '@/tools/guides';
import { tools } from '@/tools/registry';

/** Steps and questions under a tool, for new visitors and search engines. */
export function ToolGuide({ id }: { id: string }) {
  const tool = tools.find((item) => item.id === id)!;
  const { description, how, steps, questions } = guides[id];
  const price = tool.isFree
    ? 'Yes. There is no account and no payment.'
    : paymentsOn()
      ? 'You see the price before you pay. You pay only to save or copy the result, and there is no account.'
      : 'It is free for now, and there is no account.';

  return (
    <section className="mx-auto max-w-2xl space-y-6 px-4 pb-16">
      <StructuredData
        data={{
          '@type': 'WebApplication',
          name: `Konza ${tool.name}`,
          description,
          url: `${siteUrl}/${id}`,
          applicationCategory:
            tool.category === 'image'
              ? 'MultimediaApplication'
              : 'BusinessApplication',
          operatingSystem: 'Any',
          browserRequirements: 'Needs JavaScript',
          offers: tool.isFree && {
            '@type': 'Offer',
            price: 0,
            priceCurrency: 'ZMW',
          },
        }}
      />
      <div>
        <h2 className="text-2xl leading-tight font-medium">{how}</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-gray-700">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>
      <div>
        <h2 className="text-2xl leading-tight font-medium">Questions</h2>
        <div className="mt-2 divide-y-2 divide-gray-100">
          {[...questions, { ask: 'Is it free?', answer: price }].map(
            ({ ask, answer }) => (
              <details key={ask} className="group">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-lg py-3 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
                  {ask}
                  <ChevronDown
                    aria-hidden
                    className="size-5 shrink-0 transition-transform group-open:rotate-180"
                  />
                </summary>
                <p className="pb-4 text-gray-700">{answer}</p>
              </details>
            ),
          )}
        </div>
      </div>
    </section>
  );
}
