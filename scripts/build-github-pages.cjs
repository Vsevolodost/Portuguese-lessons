const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const base = process.env.BORA_PAGES_BASE || '/Portuguese-lessons/';
if (!/^\/(?:[A-Za-z0-9_-]+\/)?$/.test(base)) throw Error('Expected / or a GitHub project path such as /Portuguese-lessons/');
const out = path.join(root, 'outputs', 'github-pages');
const run = (file, args = [], cwd = root, env = process.env) => execFileSync(process.execPath, [file, ...args], { cwd, env, stdio: 'inherit' });
run(path.join(root, 'scripts', 'build-course-frontend.cjs'));
run(path.join(root, 'frontend', 'node_modules', 'typescript', 'bin', 'tsc'), ['-b'], path.join(root, 'frontend'));
run(path.join(root, 'frontend', 'node_modules', 'vite', 'bin', 'vite.js'), ['build'], path.join(root, 'frontend'), {
  ...process.env, BORA_PAGES_BASE: base, VITE_GITHUB_PAGES: 'true'
});
// Clear only this build's known output folder, never source or student data.
if (path.dirname(out) !== path.join(root, 'outputs')) throw Error('Invalid output directory');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.cpSync(path.join(root, 'dist'), out, { recursive: true, filter: source => source !== path.join(root, 'dist', 'learn') });
fs.cpSync(path.join(root, 'outputs', 'bora-v2'), path.join(out, 'learn'), { recursive: true });
// The travel-editorial welcome is the public root; the legacy #app remains available in dist for old tests/tools.
fs.copyFileSync(path.join(out, 'welcome.html'), path.join(out, 'index.html'));
const publicConfig = JSON.parse(fs.readFileSync(path.join(root, 'supabase-public.json'), 'utf8'));
const aiPractice = process.env.BORA_AI_PRACTICE_ENABLED === 'true';
fs.writeFileSync(path.join(out, 'pages-config.js'), 'window.BORA_PAGES_CONFIG=' + JSON.stringify({
  supabaseUrl: publicConfig.supabaseUrl, supabaseKey: publicConfig.supabaseKey, base,
  lessonCount: require('../course-content/lessons.json').length + 6 * require('../frontend/src/data/curriculum.json').length, aiPractice,
  ...(process.env.BORA_CLOUDFLARE_CHAT === 'true' ? { chatBackend: 'worker' } : {})
}) + ';\n');
const policy = `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ${publicConfig.supabaseUrl}; media-src 'self' blob: data: ${publicConfig.supabaseUrl}; font-src 'self' data:; connect-src 'self' ${publicConfig.supabaseUrl}; object-src 'none'; base-uri 'self'; form-action 'self' ${publicConfig.supabaseUrl} https://accounts.google.com`;
function rewrite(folder) {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) { rewrite(file); continue; }
    if (!/\.(?:html|css|js)$/.test(entry.name)) continue;
    let text = fs.readFileSync(file, 'utf8');
    text = text.replace(/(["'`])\/assets\//g, '$1' + base + 'assets/')
      .replace(/url\(\/assets\//g, 'url(' + base + 'assets/')
      .replace(/(["'])\/#/g, '$1' + base + '#')
      .replace(/href="\/(materials|photo-credits|exam-credits)\.html"/g, 'href="' + base + '$1.html"');
    if (entry.name === 'learn-entry.js') {
      text = text.replace(/(['"])\/learn\/([^'"]*)\1/g, (_, quote, route) => quote + base + 'learn/#/' + route + quote);
    }
    if (entry.name === 'index.html') {
      const injected = `<meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="strict-origin-when-cross-origin">`;
      text = text.replace(/<head>/i, '<head><meta charset="utf-8">' + injected);
      if (folder === out) {
        text = text.replace('<head>', '<head><base href="' + base + '">');
        text = text.replace(/(<script src="supabase-vendor\.js[^>]*><\/script>)/,
          '$1<script src="pages-config.js"></script><script src="pages-runtime.js"></script>');
      } else if (folder === path.join(out, 'learn')) {
        text = text.replace(injected, injected + '<link rel="icon" type="image/webp" href="' + base + 'assets/brazil-flag.webp"><script src="' + base + 'supabase-vendor.js"></script><script src="' + base + 'pages-config.js"></script><script src="' + base + 'pages-runtime.js"></script>');
      }
    }
    if (entry.name === 'index.html') text = text.replace('pages-runtime.js', 'pages-runtime.js?v=map2-ai1');
    fs.writeFileSync(file, text);
  }
}
rewrite(out);
fs.writeFileSync(path.join(out, '.nojekyll'), '');
for (const name of ['.env', '.env.bora-smoke', 'server.cjs', 'supabase-public.json']) {
  if (fs.existsSync(path.join(out, name))) throw Error('Unexpected non-public file: ' + name);
}
console.log('GitHub Pages course built at outputs/github-pages (no Vercel redirect).');
