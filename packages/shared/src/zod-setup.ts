import { z } from 'zod';

// Zod compiles fast parsers with `new Function`, after probing whether eval is allowed. Under the
// app's strict CSP the browser reports that probe as a violation even though Zod catches it, so
// browsers use Zod's interpreter instead. Servers keep the fast path. Must run before any schema is
// created, so every module that creates schemas imports this file first.
if ('document' in globalThis) {
  z.config({ jitless: true });
}
