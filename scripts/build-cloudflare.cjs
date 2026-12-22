const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
execFileSync(process.execPath, [path.join(__dirname, 'build-github-pages.cjs')], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    BORA_PAGES_BASE: process.env.BORA_PAGES_BASE || '/',
    BORA_CLOUDFLARE_CHAT: 'true',
    BORA_AI_PRACTICE_ENABLED: process.env.BORA_AI_PRACTICE_ENABLED || 'true',
  },
});
