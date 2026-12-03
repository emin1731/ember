import type { ImportPreviewResponse } from '@ember/shared';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { comparisonRows, describeFood } from '@/lib/import';

type Duplicate = ImportPreviewResponse['duplicates'][number];

function Group({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <details
      open={count > 0 && count <= 20}
      className="group rounded-[var(--radius-card)] border border-line"
    >
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-4 font-medium">
        <span>
          {title} <span className="text-ink-muted">({count})</span>
        </span>
        <ChevronDown
          aria-hidden
          className="size-5 text-ink-muted transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="border-t border-line px-4 py-3">
        {count === 0 ? <p className="text-sm text-ink-muted">None</p> : children}
      </div>
    </details>
  );
}

function DuplicateItem({ duplicate }: { duplicate: Duplicate }) {
  const existing = comparisonRows(duplicate.existing);
  const imported = comparisonRows(duplicate.imported);
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <p className="font-medium">
        Item {duplicate.index + 1}: {duplicate.imported.name}
      </p>
      <table className="mt-2 w-full text-left text-sm">
        <thead className="text-ink-muted">
          <tr>
            <th className="py-1 pr-2 font-medium">
              <span className="sr-only">Field</span>
            </th>
            <th className="py-1 pr-2 font-medium">In your library</th>
            <th className="py-1 font-medium">In the file</th>
          </tr>
        </thead>
        <tbody>
          {existing.map(([label, current], i) => {
            const next = imported[i]![1];
            const changed = next !== current;
            return (
              <tr key={label} className="border-t border-line align-top">
                <th scope="row" className="py-1 pr-2 font-normal text-ink-muted">
                  {label}
                </th>
                <td className="py-1 pr-2">{current}</td>
                <td className={`py-1 ${changed ? 'font-semibold' : ''}`}>
                  {next}
                  {changed && <span className="sr-only"> (changed)</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {duplicate.warning && (
        <p className="mt-2 rounded-lg border border-line bg-surface-muted p-2 text-sm">
          Won’t be updated: {duplicate.warning.message} Used in{' '}
          {duplicate.warning.recipes.map((recipe, i) => (
            <span key={recipe.id}>
              {i > 0 && ', '}
              <Link href={`/recipes/${recipe.id}`} className="text-accent-strong underline">
                {recipe.name}
              </Link>
            </span>
          ))}
          .
        </p>
      )}
    </li>
  );
}

/** The import preview (spec §7): new, duplicate and invalid items in collapsible groups. */
export function ImportPreview({ preview }: { preview: ImportPreviewResponse }) {
  return (
    <div className="flex flex-col gap-3">
      <Group title="New" count={preview.new.length}>
        <ul className="divide-y divide-line text-sm">
          {preview.new.map(({ index, food }) => (
            <li key={index} className="py-2 first:pt-0 last:pb-0">
              <p className="font-medium">{food.name}</p>
              <p className="text-ink-muted">{describeFood(food)}</p>
            </li>
          ))}
        </ul>
      </Group>
      <Group title="Already in your library" count={preview.duplicates.length}>
        <ul className="divide-y divide-line">
          {preview.duplicates.map((duplicate) => (
            <DuplicateItem key={duplicate.index} duplicate={duplicate} />
          ))}
        </ul>
      </Group>
      <Group title="Invalid" count={preview.invalid.length}>
        <ul className="divide-y divide-line text-sm">
          {preview.invalid.map(({ index, name, reasons }) => (
            <li key={index} className="py-2 first:pt-0 last:pb-0">
              <p className="font-medium">
                Item {index + 1}
                {name ? `: ${name}` : ''}
              </p>
              <ul className="mt-1 list-disc pl-5 text-danger">
                {reasons.map((reason) => (
                  <li key={`${reason.field}:${reason.message}`}>
                    <span className="font-medium">{reason.field}</span>: {reason.message}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Group>
    </div>
  );
}
