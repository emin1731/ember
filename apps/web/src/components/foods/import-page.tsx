'use client';

import {
  LIMITS,
  type DuplicateStrategy,
  type ImportPreviewResponse,
  type ImportResult,
} from '@ember/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useId, useState, type ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ApiError } from '@/lib/api/client';
import { foodKeys } from '@/lib/api/foods';
import { importApi } from '@/lib/api/import-export';
import { errorMessage } from '@/lib/forms';
import { byteLength, importableCount } from '@/lib/import';
import { ImportPreview } from './import-preview';

const STRATEGIES = [
  { value: 'SKIP', label: 'Skip' },
  { value: 'UPDATE', label: 'Update existing' },
] as const;

const fmt = (n: number) => n.toLocaleString('en-US');
const TOO_BIG = 'This file is larger than 1 MB. Split it into smaller files.';

/** The API's reasons for rejecting the whole file, e.g. "Malformed JSON". */
function FileError({ error }: { error: unknown }) {
  const reasons = error instanceof ApiError ? (error.problem.errors ?? []) : [];
  return (
    <Alert tone="error">
      {reasons.length === 0 ? (
        error instanceof ApiError && error.status === 413 ? (
          TOO_BIG
        ) : (
          errorMessage(error)
        )
      ) : (
        <>
          <p>This file can’t be imported:</p>
          <ul className="mt-1 list-disc pl-5">
            {reasons.map((r) => (
              <li key={`${r.field}:${r.message}`}>{r.message}</li>
            ))}
          </ul>
        </>
      )}
    </Alert>
  );
}

function Result({ result, onAgain }: { result: ImportResult; onAgain: () => void }) {
  return (
    <section aria-label="Import result" className="flex flex-col gap-4">
      <Alert tone="success">Import finished.</Alert>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ['Created', result.created],
            ['Updated', result.updated],
            ['Skipped', result.skipped],
            ['Invalid', result.invalid],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="rounded-[var(--radius-card)] bg-card shadow-card p-3">
            <dt className="text-sm text-ink-muted">{label}</dt>
            <dd className="text-lg font-semibold">{fmt(value)}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        <Link
          href="/foods"
          className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-sm font-medium text-white shadow-raised hover:bg-ink/85"
        >
          Go to Foods
        </Link>
        <Button variant="secondary" onClick={onAgain}>
          Import another file
        </Button>
      </div>
    </section>
  );
}

/** Food import (spec §7): upload or paste, preview, choose what to do with duplicates, import. */
export function ImportPage() {
  const queryClient = useQueryClient();
  const fileId = useId();
  const pasteId = useId();
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [strategy, setStrategy] = useState<DuplicateStrategy>('SKIP');

  const preview = useMutation({ mutationFn: (body: string) => importApi.preview(body) });
  const commit = useMutation({
    mutationFn: ({ body, strategy }: { body: string; strategy: DuplicateStrategy }) =>
      importApi.commit(body, strategy),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: foodKeys.all }),
  });

  const reset = () => {
    preview.reset();
    commit.reset();
    setLocalError(null);
  };
  const changeText = (value: string, name: string | null) => {
    reset();
    setText(value);
    setFileName(name);
  };
  const startOver = () => {
    changeText('', null);
    setStrategy('SKIP');
  };

  const runPreview = () => {
    reset();
    if (text.trim() === '') return setLocalError('Choose a file or paste JSON first.');
    if (byteLength(text) > LIMITS.import.maxBytes) return setLocalError(TOO_BIG);
    preview.mutate(text);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > LIMITS.import.maxBytes) {
      changeText('', null);
      return setLocalError(TOO_BIG);
    }
    changeText(await file.text(), file.name);
  };

  if (commit.data)
    return (
      <Shell>
        <Result result={commit.data} onAgain={startOver} />
      </Shell>
    );

  const data: ImportPreviewResponse | undefined = preview.data;
  const count = data ? importableCount(data, strategy) : 0;

  return (
    <Shell>
      {!data ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-ink-muted">
            Import foods from an Ember export or any file in the same JSON format (up to{' '}
            {fmt(LIMITS.import.foodsMax)} foods, 1 MB). You’ll see a preview before anything is
            saved.
          </p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={fileId} className="text-sm font-medium">
              JSON file
            </label>
            <input
              id={fileId}
              type="file"
              accept=".json,application/json"
              onChange={(event) => void onFile(event.target.files?.[0])}
              className="text-sm file:mr-3 file:min-h-11 file:rounded-full file:border-0 file:bg-surface file:shadow-raised file:px-4 file:text-sm file:font-medium hover:file:bg-surface-muted"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={pasteId} className="text-sm font-medium">
              Or paste JSON
            </label>
            <textarea
              id={pasteId}
              rows={10}
              spellCheck={false}
              value={fileName ? '' : text}
              placeholder={fileName ? `Using ${fileName}` : '{ "version": 1, "foods": [ … ] }'}
              onChange={(event) => changeText(event.target.value, null)}
              className="rounded-2xl border border-line bg-surface p-4 font-mono text-sm shadow-raised outline-none focus-visible:border-ink focus-visible:ring-4 focus-visible:ring-ink/10"
            />
          </div>
          {localError && <Alert tone="error">{localError}</Alert>}
          {preview.isError && <FileError error={preview.error} />}
          <div>
            <Button onClick={runPreview} loading={preview.isPending}>
              Preview
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <ImportPreview preview={data} />
          {data.limit.exceeded && (
            <Alert tone="error">
              This import would add {fmt(data.limit.adding)} foods to your {fmt(data.limit.active)}.
              You can have up to {fmt(data.limit.max)} active foods and recipes; archive some first.
            </Alert>
          )}
          {data.duplicates.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <p className="text-sm font-medium">Foods already in your library</p>
              <SegmentedControl
                label="Foods already in your library"
                options={STRATEGIES}
                value={strategy}
                onChange={setStrategy}
              />
            </div>
          )}
          {commit.isError && <FileError error={commit.error} />}
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => commit.mutate({ body: text, strategy })}
              loading={commit.isPending}
              disabled={count === 0 || data.limit.exceeded}
            >
              {count === 0
                ? 'Nothing to import'
                : `Import ${fmt(count)} ${count === 1 ? 'food' : 'foods'}`}
            </Button>
            <Button variant="secondary" onClick={startOver}>
              Start over
            </Button>
          </div>
        </div>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <Link
        href="/foods"
        className="inline-flex min-h-11 items-center gap-1 self-start text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Foods
      </Link>
      <h1 className="font-display text-5xl uppercase leading-[0.9] tracking-wide sm:text-6xl">
        Import foods
      </h1>
      {children}
    </main>
  );
}
