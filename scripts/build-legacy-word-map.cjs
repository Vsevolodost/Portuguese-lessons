// Восстанавливает группы слов старого словаря Bora из закоммиченных legacy-файлов.
// Запуск: node scripts/build-legacy-word-map.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const ctx = { console };
ctx.window = ctx;
ctx.self = ctx;
ctx.location = { hash: '', origin: 'https://example.test' };
ctx.document = {
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
};
ctx.navigator = {};
vm.createContext(ctx);
const files = [
  'courses-data.js',
  'audio-manifest.js',
  'audio.js',
  'study-tools.js',
  'lesson-photos.js',
  'lesson-content.js',
  'learning-kit.js',
  'comfort.js',
  'lesson-tests.js',
  'assessments.js',
  'beginner-course.js',
  'beginner-audio.js',
  'dictionary.js',
];
for (const file of files)
  vm.runInContext(fs.readFileSync(path.join(dist, file), 'utf8'), ctx, {
    filename: file,
  });
const pool = ctx.BoraDictionary.pool({});
if (!Array.isArray(pool)) throw Error('Legacy dictionary pool was not built');
const groups = pool.map((word) => ({
  pt: String(word.pt),
  ru: String(word.ru || ''),
  aliases: [...word.aliases],
}));
const header = [
  '// Сгенерировано scripts/build-legacy-word-map.cjs из legacy dist/. Не редактировать вручную.',
  'export type LegacyWordGroup = { pt: string; ru: string; aliases: string[] };',
  'export const LEGACY_WORD_GROUPS: LegacyWordGroup[] = ',
];
fs.writeFileSync(
  path.join(root, 'frontend/src/data/legacy-words.ts'),
  header[0] +
    '\n' +
    header[1] +
    '\n' +
    header[2] +
    JSON.stringify(groups) +
    ';\n',
);
console.log(
  `Legacy word groups: ${groups.length}; aliases: ${groups.reduce((n, g) => n + g.aliases.length, 0)}`,
);
