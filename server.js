// Production entry point for hosts that expect a JavaScript entry file
// (e.g. Hostinger's "Entry file: server.js"). It registers tsx's loader and
// runs the TypeScript Express app in server.ts. Do not delete or generate
// this file from the build.
//
// No top-level await here: Hostinger's LiteSpeed runner loads the entry file
// with require(), which cannot load ESM that uses top-level await.
import { register } from 'tsx/esm/api';

// server.js is only used to start the app in production; serve the built
// dist/ files unless the host explicitly says otherwise.
process.env.NODE_ENV ||= 'production';

register();
import('./server.ts').catch((err) => {
  console.error(err);
  process.exit(1);
});
