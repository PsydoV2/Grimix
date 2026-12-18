/**
 * CLI flow, separated from `cli.ts` so tests can call it with their own argv, env and output.
 */
import { parseArgs } from 'node:util';
import { ApiCallError, DEFAULT_MIN_SOLVE_MS, solveChallenge, verifyToken } from './demo.js';
import { ALLOWED_HOSTNAMES, LocalhostOnlyError, assertLocalApi } from './guard.js';

export const DEFAULT_API = 'http://localhost:3001/api';

export interface Io {
  out: (line: string) => void;
  err: (line: string) => void;
}

const consoleIo: Io = {
  out: (line) => console.log(line),
  err: (line) => console.error(line),
};

const HELP = `Grimix bypass demo (educational, localhost only)

Solves a challenge of your OWN local Grimix backend without a camera, to show
why Grimix is a showcase and not a bot protection.

Usage:
  pnpm --filter @grimix/bypass-demo start -- [--api <url>] [--min-solve-ms <ms>]

Options:
  --api <url>            API base URL (default ${DEFAULT_API}).
                         Only ${ALLOWED_HOSTNAMES.join(', ')} are accepted.
  --min-solve-ms <ms>    Server MIN_SOLVE_MS to wait for (default ${DEFAULT_MIN_SOLVE_MS}).
  -h, --help             Show this help.

Environment:
  GRIMIX_SECRET          Optional. If set, the token is also checked via /verify,
                         like a website backend would. The secret is never printed.`;

const BANNER = [
  '=== Grimix bypass demo ===',
  'An EDUCATIONAL self-test against your own backend, localhost only.',
  'No camera, no face, no hand. Just HTTP and a bit of patience.',
];

/** Runs the demo and returns the process exit code. */
export async function run(
  argv: string[],
  env: Record<string, string | undefined> = process.env,
  io: Io = consoleIo,
): Promise<number> {
  let values: { api?: string; 'min-solve-ms'?: string; help?: boolean };
  try {
    ({ values } = parseArgs({
      // pnpm may forward the `--` separator literally.
      args: argv.filter((arg) => arg !== '--'),
      options: {
        api: { type: 'string' },
        'min-solve-ms': { type: 'string' },
        help: { type: 'boolean', short: 'h' },
      },
      strict: true,
    }));
  } catch (error) {
    io.err(error instanceof Error ? error.message : String(error));
    io.err('Run with --help for usage.');
    return 1;
  }
  if (values.help) {
    io.out(HELP);
    return 0;
  }

  const api = values.api ?? DEFAULT_API;
  try {
    assertLocalApi(api);
  } catch (error) {
    if (error instanceof LocalhostOnlyError) {
      io.err(`Refusing to run: ${error.message}`);
      io.err('This demo exists to show a limit of YOUR OWN Grimix instance on YOUR OWN machine.');
      io.err('It will not touch anyone else’s server, and there is no flag to change that.');
      return 1;
    }
    throw error;
  }

  let minSolveMs = DEFAULT_MIN_SOLVE_MS;
  if (values['min-solve-ms'] !== undefined) {
    minSolveMs = Number(values['min-solve-ms']);
    if (!Number.isInteger(minSolveMs) || minSolveMs < 0) {
      io.err('--min-solve-ms must be a non-negative integer.');
      return 1;
    }
  }

  for (const line of BANNER) io.out(line);
  io.out('');
  io.out(`Target: ${api}`);

  try {
    const result = await solveChallenge({ api, minSolveMs, log: io.out });
    io.out('');
    io.out(`🎉 Got a one-time token (valid until ${result.expiresAt}):`);
    io.out(`   ${result.token}`);

    const secret = env.GRIMIX_SECRET?.trim();
    if (secret) {
      const verdict = await verifyToken({ api, token: result.token, secret });
      io.out('');
      io.out(
        verdict.success
          ? `✅ /verify says success: true (steps ${verdict.steps.join(', ')}). A website would let us in.`
          : `❌ /verify says success: false (${verdict.reason}).`,
      );
    } else {
      io.out('');
      io.out('(Set GRIMIX_SECRET to also call /verify like a website backend would.)');
    }

    io.out('');
    io.out('Why did that work? The gesture is recognised in the browser, so the server only');
    io.out('ever sees challenge IDs, step IDs and timings – it has to trust the browser.');
    io.out('That is the deliberate price of "no image leaves the device", and exactly why');
    io.out('Grimix is a showcase and NOT a bot protection. See tools/bypass-demo/README.md.');
    return 0;
  } catch (error) {
    if (error instanceof ApiCallError) {
      io.err(`The server said no: ${error.status} ${error.code} – ${error.message}`);
      return 1;
    }
    const message = error instanceof Error ? error.message : String(error);
    io.err(`Could not reach the Grimix backend at ${api}: ${message}`);
    io.err('Is the server running locally? See tools/bypass-demo/README.md.');
    return 1;
  }
}
