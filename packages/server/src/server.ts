/**
 * Standalone entry point (local, PM2 fork mode, Docker): reads config from the
 * environment, listens on 0.0.0.0 and shuts down gracefully on SIGINT/SIGTERM.
 */
import { closeDeps, createApp, createDefaultDeps } from './app.js';
import { ConfigError, loadConfig, type Config } from './config.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

let config: Config;
try {
  config = loadConfig(process.env);
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(`[grimix] ${error.message}\n[grimix] Startup aborted. See .env.example.`);
    process.exit(1);
  }
  throw error;
}

const deps = createDefaultDeps();
const app = createApp(config, deps);

const server = app.listen(config.port, '0.0.0.0', (error?: Error) => {
  if (error) {
    console.error(`[grimix] failed to listen on port ${config.port}: ${error.message}`);
    process.exit(1);
  }
  console.log(`[grimix] server listening on http://0.0.0.0:${config.port}`);
});

let shuttingDown = false;
function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[grimix] ${signal} received, shutting down`);
  setTimeout(() => {
    console.error('[grimix] shutdown timed out, forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();
  server.close(() => {
    void closeDeps(deps).finally(() => process.exit(0));
  });
  server.closeIdleConnections();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
