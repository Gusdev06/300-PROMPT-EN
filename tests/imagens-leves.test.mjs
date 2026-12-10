// TKT-185 + TKT-093: banner do plano Completo leve e sem imagem carregada do CDN da Geraew.
//   node --test tests/imagens-leves.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

function htmlFiles(dir) {
  const found = [];
  for (const name of readdirSync(dir)) {
    if (name === '.git' || name === 'node_modules') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) found.push(...htmlFiles(path));
    else if (name.endsWith('.html')) found.push(path);
  }
  return found;
}

test('nenhuma página carrega imagem de cdn.geraew.com.br', () => {
  const offenders = htmlFiles(repoRoot)
    .filter((file) => readFileSync(file, 'utf8').includes('cdn.geraew.com.br'))
    .map((file) => relative(repoRoot, file));
  assert.deepEqual(offenders, []);
});

test('o banner do plano Completo pesa menos de 200 KB em todos os idiomas', () => {
  for (const dir of ['en', 'es', 'de', 'in', 'fr', 'fr-2']) {
    const size = statSync(join(repoRoot, dir, 'geraew-ai (1).jpg')).size;
    assert.ok(size < 200 * 1024, `${dir}/geraew-ai (1).jpg tem ${size} bytes`);
  }
});

test('todo banner geraew-ai (1).jpg é lazy e tem width e height', () => {
  const bad = [];
  for (const file of htmlFiles(repoRoot)) {
    if (relative(repoRoot, file).startsWith('arquivadas')) continue;
    const html = readFileSync(file, 'utf8');
    for (const [tag] of html.matchAll(/<img class="offer-banner"[^>]*>/g)) {
      if (!tag.includes('geraew-ai')) continue;
      if (!/loading="lazy"/.test(tag) || !/\bwidth="\d+"/.test(tag) || !/\bheight="\d+"/.test(tag)) bad.push(relative(repoRoot, file));
    }
  }
  assert.deepEqual(bad, []);
});

test('a foto do topo dos quizzes mora no repositório', () => {
  assert.ok(existsSync(join(repoRoot, 'es/assets/quiz-hero-vestida.webp')));
  for (const quiz of ['es/quiz.html', 'pt/quiz.html']) {
    const html = readFileSync(join(repoRoot, quiz), 'utf8');
    assert.match(html, /src="\/es\/assets\/quiz-hero-vestida\.webp"/);
    assert.match(html, /const HERO_CLOTHED = '\/es\/assets\/quiz-hero-vestida\.webp'/);
  }
});
