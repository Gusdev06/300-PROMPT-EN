// 20/12: o título do topo nascia invisível até o script do fim da página rodar (5 a 8 s em celular lento)
// e os 3 vídeos da seção "will generate" (3,9 MB) baixavam na abertura.
//   node --test tests/topo-visivel.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const salesPages = ['en', 'es', 'it', 'pt', 'in', 'en/kit', 'de', 'fr', 'fr-2'];
const readPage = (dir) => readFileSync(`${repoRoot}/${dir}/index.html`, 'utf8');

test('o topo aparece na primeira pintura, sem esperar script', () => {
  for (const dir of salesPages) {
    const html = readPage(dir);
    const start = html.indexOf('<section class="hero">');
    const hero = html.slice(start, html.indexOf('</section>', start));
    const hidden = [...hero.matchAll(/class="reveal([^"]*)"/g)].filter(([, rest]) => !rest.split(' ').includes('visible'));
    assert.ok(start > 0 && hero.includes('<h1'), `${dir}: hero sem h1`);
    assert.equal(hidden.length, 0, `${dir}: bloco do topo escondido até o script rodar`);
  }
});

test('os 3 vídeos da seção de exemplos só baixam perto da tela', () => {
  for (const dir of salesPages) {
    const html = readPage(dir);
    const videos = [...html.matchAll(/<video src="[^"]*\/video-[123]\.mp4"[^>]*>/g)].map(([tag]) => tag);
    assert.equal(videos.length, 3, `${dir}: esperava 3 vídeos`);
    for (const tag of videos) {
      assert.match(tag, /preload="none"/, `${dir}: ${tag}`);
      assert.doesNotMatch(tag, /autoplay/, `${dir}: ${tag}`);
    }
    assert.match(html, /querySelectorAll\('(#video-bump video,)?\.grid-ex video'\)/, `${dir}: sem o script que dá play`);
  }
});
