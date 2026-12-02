// Production entry point for hosts that expect a JavaScript entry file
// (e.g. Hostinger's "Entry file: server.js"). It registers tsx's loader and
// runs the TypeScript Express app in server.ts. Do not delete or generate
// this file from the build.
import { register } from 'tsx/esm/api';

register();
await import('./server.ts');
