// Production entry point for hosts that expect a JavaScript entry file
// (e.g. Hostinger's "Entry file: server.js"). It registers tsx's loader and
// runs the TypeScript Express app in server.ts. Do not delete or generate
// this file from the build.
//
// No top-level await here: Hostinger's LiteSpeed runner loads the entry file
// with require(), which cannot load ESM that uses top-level await.
import { register } from 'tsx/esm/api';

register();
import('./server.ts').catch((err) => {
  console.error(err);
  process.exit(1);
});
