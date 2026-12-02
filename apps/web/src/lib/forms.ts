import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { PROBLEM_TYPES } from '@ember/shared';
import { ApiError } from './api/client';

/** A user-facing sentence for an API error that isn't about a specific field. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (error.status === 0) return 'Cannot reach Ember. Check your connection and try again.';
  if (error.type === PROBLEM_TYPES.rateLimited) {
    return `Too many attempts. ${error.problem.detail ?? 'Please wait a moment.'}`;
  }
  if (error.status >= 500) return 'Something went wrong on our side. Please try again.';
  return error.problem.title;
}

/**
 * Shows an API error on the form: field errors from problem details go to their inputs, anything
 * else becomes the form-level (`root`) error.
 */
export function applyApiError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): void {
  const fieldErrors =
    error instanceof ApiError
      ? (error.problem.errors ?? []).filter((e) => (fields as readonly string[]).includes(e.field))
      : [];
  for (const e of fieldErrors) setError(e.field as Path<T>, { message: e.message });
  if (fieldErrors.length === 0) setError('root', { message: errorMessage(error) });
}
