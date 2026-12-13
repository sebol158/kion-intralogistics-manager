import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = '/home/antigravity';
const jsOrder = [
  'js/data.js',
  'js/audio.js',
  'js/pathfinding.js',
  'js/simulation.js',
  'js/renderer.js',
  'js/tutorial.js',
  'js/ui.js',
  'js/main.js'
];

for (const file of jsOrder) {
  const full = path.join(root, file);
  execSync(`node --check "${full}"`, { stdio: 'inherit' });
}
console.log('All JS files passed syntax check.');

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8');
const jsCombined = jsOrder
  .map((f) => `/* === ${f} === */\n` + fs.readFileSync(path.join(root, f), 'utf8'))
  .join('\n\n');

let bundled = html
  .replace(/^\s*<link rel="(?:manifest|icon|apple-touch-icon)"[^>]*>\r?\n/gm, '')
  .replace(
    '<link rel="stylesheet" href="css/styles.css" />',
    `<style>\n${css}\n  </style>`
  );

const scriptBlockRegex = /<script src="js\/data\.js"><\/script>[\s\S]*?<script src="js\/main\.js"><\/script>/;
if (!scriptBlockRegex.test(bundled)) {
  throw new Error('Could not locate script block in index.html');
}

bundled = bundled.replace(
  scriptBlockRegex,
  () => `<script>\n${jsCombined}\n  </script>`
);

const outDir = path.join(root, 'dist');
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'kion_warehouse_tycoon.html');
fs.writeFileSync(outPath, bundled, 'utf8');
console.log('Bundled standalone HTML to:', outPath, 'size bytes:', Buffer.byteLength(bundled, 'utf8'));
