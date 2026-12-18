#!/usr/bin/env node
/** Entry point: `pnpm --filter @grimix/bypass-demo start -- --api http://localhost:3001/api`. */
import { run } from './run.js';

process.exitCode = await run(process.argv.slice(2));
