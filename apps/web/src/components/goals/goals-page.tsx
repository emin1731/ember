'use client';

import { todayInTimeZone, type GoalRequest, type GoalResponse } from '@ember/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { useToast } from '@/components/ui/toast';
import { goalKeys, goalsApi } from '@/lib/api/goals';
import { useMe } from '@/lib/api/queries';
import { statsKeys } from '@/lib/api/stats';
import { formatShortDate } from '@/lib/day-labels';
import { errorMessage } from '@/lib/forms';
import { goalFormDefaults } from '@/lib/goal-form';
import { GoalForm } from './goal-form';

const fmt = (n: number) => n.toLocaleString('en-US');

function GoalValues({ goal }: { goal: GoalResponse }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {[
        { label: 'Calories', value: `${fmt(goal.calories)} kcal`, dot: null },
        { label: 'Protein', value: `${goal.protein} g`, dot: 'bg-protein' },
        { label: 'Carbs', value: `${goal.carbs} g`, dot: 'bg-carbs' },
        { label: 'Fat', value: `${goal.fat} g`, dot: 'bg-fat' },
      ].map(({ label, value, dot }) => (
        <div
          key={label}
          className={`rounded-[var(--radius-tile)] p-4 ${dot ? 'bg-surface ring-1 ring-line' : 'bg-night text-white'}`}
        >
          <dt
            className={`flex items-center gap-2 text-sm ${dot ? 'text-ink-muted' : 'text-night-muted'}`}
          >
            {dot && <span aria-hidden className={`size-2.5 rounded-full ${dot}`} />}
            {label}
          </dt>
          <dd className="mt-3 font-display text-3xl uppercase leading-none tracking-wide">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Goals page (spec §3.6): current goals, a form to set new ones, and the history. */
export function GoalsPage() {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [deleting, setDeleting] = useState<GoalResponse | null>(null);
  const current = useQuery({
    queryKey: goalKeys.current,
    queryFn: ({ signal }) => goalsApi.current(signal),
  });
  const history = useQuery({
    queryKey: goalKeys.list,
    queryFn: ({ signal }) => goalsApi.list(signal),
  });

  /** Goals change what every day shows, so cached days are refreshed too. */
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: goalKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['day'] }),
      queryClient.invalidateQueries({ queryKey: statsKeys.all }),
    ]);

  const save = useMutation({
    mutationFn: (goal: GoalRequest) => goalsApi.save(goal),
    onSuccess: async (saved) => {
      await refresh();
      toast.show({
        message: `Goals saved from ${formatShortDate(saved.effectiveFrom)}`,
        tone: 'success',
      });
    },
  });
  const remove = useMutation({
    mutationFn: (goal: GoalResponse) => goalsApi.remove(goal.id),
    onSuccess: async (_data, goal) => {
      setDeleting(null);
      await refresh();
      toast.show({
        message: `Removed the goals from ${formatShortDate(goal.effectiveFrom)}`,
        tone: 'success',
      });
    },
    onError: (error) => toast.show({ message: errorMessage(error), tone: 'error' }),
  });

  if (!me) return null;
  const today = todayInTimeZone(me.timezone);
  const currentGoal = current.data?.goal ?? null;

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6">
      <h1 className="font-display text-5xl uppercase leading-[0.9] tracking-wide sm:text-6xl">
        Goals
      </h1>

      {current.isPending || history.isPending ? (
        <div className="flex justify-center py-12 text-ink-muted">
          <Spinner />
        </div>
      ) : current.isError || history.isError ? (
        <Alert tone="error">{errorMessage(current.error ?? history.error)}</Alert>
      ) : (
        <>
          <Card
            title="Current goals"
            description={
              currentGoal ? `Since ${formatShortDate(currentGoal.effectiveFrom)}` : undefined
            }
          >
            {currentGoal ? (
              <GoalValues goal={currentGoal} />
            ) : (
              <p className="text-sm text-ink-muted">
                No goals yet. Set them below to see how much is left each day.
              </p>
            )}
          </Card>

          <Card title="Set goals" description="New goals apply from the date you choose onwards.">
            <GoalForm
              key={currentGoal?.id ?? 'none'}
              defaultValues={goalFormDefaults(today, currentGoal)}
              timezone={me.timezone}
              saving={save.isPending}
              onSubmit={(goal) => save.mutateAsync(goal)}
            />
          </Card>

          <Card title="History">
            {history.data.items.length === 0 ? (
              <p className="text-sm text-ink-muted">Your goal changes will be listed here.</p>
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-tile)] bg-surface">
                {history.data.items.map((goal) => {
                  const status =
                    goal.id === currentGoal?.id
                      ? 'Current'
                      : goal.effectiveFrom > today
                        ? 'Upcoming'
                        : null;
                  return (
                    <li key={goal.id} className="flex items-center gap-3 py-2.5 pl-4 pr-2">
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="font-medium">
                          From {formatShortDate(goal.effectiveFrom)}
                          {status && (
                            <span
                              className={`ml-2 rounded-full px-2 py-0.5 text-xs font-medium ${status === 'Current' ? 'bg-success text-success-ink' : 'bg-surface-muted text-ink'}`}
                            >
                              {status}
                            </span>
                          )}
                        </span>
                        <span className="text-sm text-ink-muted">
                          {fmt(goal.calories)} kcal · protein {goal.protein} g · carbs {goal.carbs}{' '}
                          g · fat {goal.fat} g
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete the goals from ${formatShortDate(goal.effectiveFrom)}`}
                        onClick={() => setDeleting(goal)}
                        className="flex size-11 items-center justify-center rounded-full text-ink-muted hover:bg-surface-muted hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                      >
                        <Trash2 aria-hidden className="size-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="Delete these goals?"
        description={
          deleting &&
          `The goals from ${formatShortDate(deleting.effectiveFrom)} are removed. Those days use the earlier goals instead.`
        }
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onCancel={() => setDeleting(null)}
      />
    </main>
  );
}
