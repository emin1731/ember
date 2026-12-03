import {
  importPreviewResponseSchema,
  importResultSchema,
  type DuplicateStrategy,
} from '@ember/shared';
import { apiDownload, apiFetch } from './client';

/** The import file is sent exactly as the user gave it; the API validates it (spec §7). */
export const importApi = {
  preview: (text: string) =>
    apiFetch('/foods/import/preview', {
      method: 'POST',
      rawBody: text,
      schema: importPreviewResponseSchema,
    }),
  commit: (text: string, strategy: DuplicateStrategy) =>
    apiFetch(`/foods/import?duplicateStrategy=${strategy}`, {
      method: 'POST',
      rawBody: text,
      schema: importResultSchema,
    }),
};

/** Downloads an API file and hands it to the browser as a saved file. */
export async function downloadFile(path: string): Promise<string> {
  const { blob, filename } = await apiDownload(path);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return filename;
}
