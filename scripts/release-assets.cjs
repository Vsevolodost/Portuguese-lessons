const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const sha = data => createHash('sha256').update(data).digest('hex');
function prepareRelease(out, base) {
  const routes = ['oi', 'origem', 'familia', 'compras', 'historias', 'opiniao'];
  const images = routes.map(name => {
    const source = path.join(out, 'assets', 'routes', name + '.webp');
    const bytes = fs.readFileSync(source);
    if (bytes.length < 1000) throw Error('Invalid route artwork: ' + name);
    const hash = sha(bytes);
    const url = 'assets/routes/' + name + '.' + hash.slice(0, 16) + '.webp';
    fs.copyFileSync(source, path.join(out, url));
    return { name, url, sha256: hash };
  });
  const welcome = path.join(out, 'welcome.js');
  let js = fs.readFileSync(welcome, 'utf8');
  const art = Object.fromEntries(images.map(row => [row.name, row.url]));
  const old = 'const routeArt = (name) => ' + String.fromCharCode(96) + 'assets/routes/${name}.webp' + String.fromCharCode(96) + ';';
  if (!js.includes(old)) throw Error('Route artwork resolver changed; update release fingerprinting');
  js = js.replace(old, 'const routeArt = (name) => (' + JSON.stringify(art) + ')[name];');
  fs.writeFileSync(welcome, js);
  function versionHtml(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) { versionHtml(file); continue; }
      if (!entry.name.endsWith('.html')) continue;
      let html = fs.readFileSync(file, 'utf8');
      html = html.replace(/((?:src|href)=")([^"?#]+\.(?:js|css))(?:\?[^"#]*)?(")/g, (all, prefix, url, suffix) => {
        const local = url.startsWith(base) ? path.join(out, url.slice(base.length)) : path.resolve(dir, url);
        if (!local.startsWith(out + path.sep) || !fs.existsSync(local)) return all;
        return prefix + url + '?v=' + sha(fs.readFileSync(local)).slice(0, 16) + suffix;
      });
      fs.writeFileSync(file, html);
    }
  }
  versionHtml(out);
  // Revalidate entry points and unversioned resources on every visit.
  fs.writeFileSync(path.join(out, '_headers'), '/*\n  Cache-Control: public, max-age=0, must-revalidate\n');
  const entry = fs.readFileSync(path.join(out, 'learn', 'index.html'), 'utf8');
  const bundle = entry.match(/src="([^"]+\.js)(?:\?[^"]*)?"/gi) || [];
  const files = ['index.html', 'welcome.js', 'pages-config.js', 'pages-runtime.js', 'learn/index.html', ...images.map(r => r.url)];
  for (const tag of bundle) {
    const url = tag.match(/src="([^"?]+)/)[1];
    const relative = url.startsWith(base) ? url.slice(base.length) : 'learn/' + url;
    if (fs.existsSync(path.join(out, relative))) files.push(relative);
  }
  const lessons = require('../course-content/lessons.json').length + 6 * require('../frontend/src/data/curriculum.json').length;
  const manifest = { revision: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), lessonCount: lessons, images,
    files: [...new Set(files)].map(url => ({ url, sha256: sha(fs.readFileSync(path.join(out, url))) })) };
  manifest.id = sha(JSON.stringify(manifest)).slice(0, 16);
  fs.writeFileSync(path.join(out, 'release.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('Release ' + manifest.id + ': ' + lessons + ' lessons, ' + images.length + ' fingerprinted route images');
}
module.exports = { prepareRelease };
