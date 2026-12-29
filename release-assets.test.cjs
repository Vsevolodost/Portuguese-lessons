const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { prepareRelease } = require('./scripts/release-assets.cjs');

const sha = data => createHash('sha256').update(data).digest('hex');

test('Release fingerprints route artwork and versions entry assets', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'bora-release-'));
  try {
    fs.mkdirSync(path.join(out, 'assets', 'routes'), { recursive: true });
    fs.mkdirSync(path.join(out, 'learn', 'assets'), { recursive: true });
    const names = ['oi', 'origem', 'familia', 'compras', 'historias', 'opiniao'];
    for (const [i, name] of names.entries()) {
      const bytes = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(2048, i + 1)]);
      fs.writeFileSync(path.join(out, 'assets', 'routes', name + '.webp'), bytes);
    }
    fs.writeFileSync(
      path.join(out, 'welcome.js'),
      'const routeArt = (name) => `assets/routes/${name}.webp`;\nexport { routeArt };\n'
    );
    fs.writeFileSync(path.join(out, 'welcome.css'), 'body{color:red}');
    fs.writeFileSync(path.join(out, 'pages-config.js'), 'window.BORA_PAGES_CONFIG={};');
    fs.writeFileSync(path.join(out, 'pages-runtime.js'), 'console.log("runtime");');
    fs.writeFileSync(
      path.join(out, 'index.html'),
      '<script src="welcome.js" defer></script><link rel="stylesheet" href="welcome.css">'
    );
    fs.writeFileSync(
      path.join(out, 'learn', 'assets', 'index-ABC.js'),
      'console.log("learn bundle")'
    );
    fs.writeFileSync(path.join(out, 'learn', 'index.html'), '<script src="/learn/assets/index-ABC.js"></script>');

    prepareRelease(out, '/');

    const welcomeJs = fs.readFileSync(path.join(out, 'welcome.js'), 'utf8');
    const map = JSON.parse(welcomeJs.match(/routeArt = \(name\) => \((\{.*?\})\)\[name\]/s)[1]);
    for (const name of names) {
      assert.match(map[name], new RegExp('^assets/routes/' + name + '\\.[0-9a-f]{16}\\.webp$'));
      assert.ok(fs.existsSync(path.join(out, map[name])));
    }
    assert.ok(!welcomeJs.includes('${name}.webp'));

    const index = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
    assert.match(index, /welcome\.js\?v=[0-9a-f]{16}/);
    assert.match(index, /welcome\.css\?v=[0-9a-f]{16}/);
    const learn = fs.readFileSync(path.join(out, 'learn', 'index.html'), 'utf8');
    assert.match(learn, /\/learn\/assets\/index-ABC\.js\?v=[0-9a-f]{16}/);

    const manifest = JSON.parse(fs.readFileSync(path.join(out, 'release.json'), 'utf8'));
    assert.equal(manifest.lessonCount, 340);
    assert.equal(manifest.images.length, 6);
    for (const image of manifest.images) {
      assert.equal(sha(fs.readFileSync(path.join(out, image.url))), image.sha256);
    }
    assert.match(fs.readFileSync(path.join(out, '_headers'), 'utf8'), /max-age=0, must-revalidate/);
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});
