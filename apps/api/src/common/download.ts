import type { Response } from 'express';

/** Makes the response a file download (JSON body, never cached). */
export function sendAsDownload(res: Response, filename: string): void {
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.type('application/json');
}
