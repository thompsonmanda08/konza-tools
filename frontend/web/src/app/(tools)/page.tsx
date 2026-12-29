import { JobStage } from '@/components/layout/job-stage';
import { ToolFinder } from '@/components/layout/tool-finder';
import { StructuredData } from '@/components/tools/structured-data';
import { ToolCard } from '@/components/tools/tool-card';
import { siteUrl } from '@/lib/site';
import { categories, tools } from '@/tools/registry';

const soon = tools.filter((tool) => tool.status !== 'ready');

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-4 lg:pb-8">
      <StructuredData
        data={{ '@type': 'WebSite', name: 'Konza', url: siteUrl }}
      />
      <JobStage />

      <section className="pt-14 lg:pt-20">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <h2 className="text-3xl leading-tight font-medium lg:text-4xl">
            All tools
          </h2>
          <ToolFinder />
        </div>
        {categories.map(({ id, name }) => (
          <div key={id} className="scroll-mt-20 pt-8" id={id}>
            <h3 className="mb-2 text-xl font-medium">{name}</h3>
            <ul className="grid gap-x-8 gap-y-1 md:grid-cols-2 lg:grid-cols-3 lg:gap-4 xl:grid-cols-4">
              {tools
                .filter(
                  (tool) => tool.category === id && tool.status === 'ready',
                )
                .map((tool, index) => (
                  <li key={tool.id}>
                    <ToolCard order={index} tool={tool} />
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="mt-14 grid gap-8 rounded-4xl bg-gray-900 px-6 py-9 text-white lg:mt-20 lg:grid-cols-2 lg:gap-x-10 lg:gap-y-14 lg:p-14">
        <h2 className="text-3xl leading-tight font-medium lg:col-span-full lg:text-4xl">
          Your files stay on your device.
        </h2>
        <div>
          <h3 className="text-lg font-medium">Nothing is uploaded</h3>
          <p className="mt-1 text-gray-300">
            The work is done in your browser. Close the page and it is gone.
          </p>
        </div>
        <div>
          <h3 className="text-lg font-medium">No account</h3>
          <p className="mt-1 text-gray-300">Open a tool, use it, leave.</p>
        </div>
      </section>

      {soon.length > 0 && (
        <p className="mt-6 text-gray-600">
          Coming soon:{' '}
          {soon.map((tool, index) => (
            <span key={tool.id}>
              {index > 0 && ', '}
              <span className="font-medium text-gray-900">{tool.name}</span>
            </span>
          ))}
          .
        </p>
      )}
    </div>
  );
}
