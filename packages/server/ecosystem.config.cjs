/**
 * PM2 example for the Grimix backend (no secrets in here: they come from packages/server/.env).
 *
 *   pnpm --filter @grimix/server build
 *   cp packages/server/.env.example packages/server/.env   # then edit it
 *   pm2 start packages/server/ecosystem.config.cjs
 *
 * Fork mode with exactly one instance: challenges and tokens live in memory, so cluster mode or
 * several instances would reject valid tokens. Cluster mode is not supported without Redis.
 */
module.exports = {
  apps: [
    {
      name: 'grimix-server',
      cwd: __dirname,
      script: 'dist/server.js',
      // Node 24 loads the variables from .env itself (missing file = use the process environment).
      node_args: '--env-file-if-exists=.env',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '256M',
      // Matches the server's own 10 s graceful-shutdown timeout.
      kill_timeout: 12000,
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
