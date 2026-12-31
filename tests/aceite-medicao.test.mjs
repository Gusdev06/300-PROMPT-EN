// Aceite da medição (TKT-140): nenhuma página no ar pode carregar Pixel, UTMify ou Google Analytics fora do portão.
//   node --test tests/aceite-medicao.test.mjs
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { applyGate, loadsMeasurement } from '../tools/aceite-medicao/aplicar.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const SKIPPED_DIRECTORIES = new Set(['arquivadas', 'node_modules', '.git', 'tests', 'tools']);

function listPages(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return SKIPPED_DIRECTORIES.has(entry.name) ? [] : listPages(fullPath);
    return entry.name.endsWith('.html') ? [fullPath] : [];
  });
}
const pages = listPages(repoRoot).map((file) => ({ name: path.relative(repoRoot, file), html: readFileSync(file, 'utf8') }));

test('todo medidor das páginas no ar está preso no portão, e o portão está em dia', () => {
  let measuredPages = 0;
  for (const { name, html } of pages) {
    const loaders = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(([, attributes, body]) => loadsMeasurement(attributes, body));
    if (loaders.length) measuredPages += 1;
    for (const [, attributes] of loaders) assert.match(attributes, /type="text\/plain" data-medicao/, `${name}: medidor solto`);
    assert.doesNotMatch(html, /<img[^>]*facebook\.com\/tr\?/, `${name}: imagem do Pixel não espera o aceite`);
    assert.equal(applyGate(html), html, `${name}: rode tools/aceite-medicao/aplicar.mjs`);
  }
  assert.ok(measuredPages >= 44, `esperava 44 páginas com medição, achei ${measuredPages}`);
});

test('página nova com Pixel solto é presa; quem só chama fbq fica igual', () => {
  const gated = applyGate("<head><script>x('https://connect.facebook.net/en_US/fbevents.js')</script></head><script>fbq('track','A')</script>");
  assert.match(gated, /<script type="text\/plain" data-medicao>x\(/);
  assert.match(gated, /<script>fbq\('track','A'\)<\/script>$/);
  assert.equal(applyGate(gated), gated);
});
