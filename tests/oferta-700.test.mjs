// Oferta 700 (?n=700) e prazo do presente de fim de ano (16/12/2026).
//   node --test tests/oferta-700.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import vm from 'node:vm';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const script = read('shared/oferta-700.js');
const PAGES_700 = ['en/index.html', 'es/index.html'];

/** Roda o script numa página falsa e devolve uma função que passa um texto pelo observador, como o navegador faz. */
function runOn(search, title, code = script) {
  let onChange = null;
  const window = {};
  const document = { title, documentElement: {}, addEventListener() {} };
  vm.runInNewContext(code, {
    window, document, location: { search },
    MutationObserver: class { constructor(callback) { onChange = callback; } observe() {} disconnect() {} },
  });
  const swap = (text, parent = 'P') => {
    if (!onChange) return text;
    const node = { nodeType: 3, nodeValue: text, parentNode: { nodeName: parent } };
    onChange([{ type: 'characterData', target: node }]);
    return node.nodeValue;
  };
  return { window, document, swap, active: window.tamlOferta700.active };
}

/** Textos visíveis da página, um por nó, sem script, style nem comentário. */
function visibleTexts(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '')
    .split(/<[^>]+>/)
    .filter((text) => text.trim());
}

test('sem ?n=700 a página não muda', () => {
  for (const search of ['', '?utm_source=FB', '?n=300', '?n=7000', '?utm_content=n=700x']) {
    const page = runOn(search, '300+ Prompts');
    assert.equal(page.active, false, search);
    assert.equal(page.document.title, '300+ Prompts');
    assert.equal(page.swap('300+ prompts'), '300+ prompts');
  }
});

test("MODO 'off' desliga mesmo com ?n=700", () => {
  assert.equal(runOn('?n=700', 'x', script.replace("MODO = 'on'", "MODO = 'off'")).active, false);
});

test('com ?n=700 nenhum texto visível de /en e /es continua dizendo 300+', () => {
  for (const path of PAGES_700) {
    const html = read(path);
    const page = runOn('?utm_source=FB&n=700&fbclid=x', /<title>([^<]*)<\/title>/.exec(html)[1]);
    assert.equal(page.active, true);
    assert.match(page.document.title, /700\+/);
    const before = visibleTexts(html).filter((text) => text.includes('300+'));
    assert.ok(before.length >= 12, `${path}: só ${before.length} textos com 300+`);
    for (const text of before) assert.doesNotMatch(page.swap(text), /300\+/, `${path}: ${text.trim().slice(0, 80)}`);
  }
});

test('cada frase própria ainda existe na página da língua dela', () => {
  const rules = [...script.matchAll(/^ {4}\[(\/.+\/)g, '/gm)].map((m) => new RegExp(m[1].slice(1, -1)));
  assert.equal(rules.length, 8);
  const texts = { en: visibleTexts(read('en/index.html')), es: visibleTexts(read('es/index.html')) };
  rules.forEach((rule, index) => {
    const lang = index < 4 ? 'en' : 'es';
    assert.equal(texts[lang].filter((text) => rule.test(text)).length, 1, `${lang}: ${rule}`);
  });
});

test('a entrega por e-mail continua honesta: pack de 300 + biblioteca de 700+', () => {
  const en = runOn('?n=700', '');
  assert.match(en.swap('email (check spam) with the 300+ prompts in copy-paste format, the bonuses'), /300-prompt pack in copy-paste format, the full library of 700\+ prompts inside your account, the bonuses/);
  assert.match(en.swap('con los 300+ prompts en formato copiar-pegar, los bonos'), /pack de 300 prompts en formato copiar-pegar, la biblioteca completa de 700\+ prompts dentro de tu cuenta, los bonos/);
});

test('o código dentro de script e style não é tocado', () => {
  const page = runOn('?n=700', '');
  assert.equal(page.swap("var t='300+'", 'SCRIPT'), "var t='300+'");
});

test('a tag é síncrona, está no <head> e vem antes do corpo', () => {
  for (const path of PAGES_700) {
    const html = read(path);
    const at = html.indexOf('<script src="/shared/oferta-700.js?v=');
    assert.ok(at > 0 && at < html.indexOf('</head>'), path);
    assert.doesNotMatch(html.slice(at, html.indexOf('>', at)), /async|defer/);
  }
});

test('o banner de 700 pesa menos de 200 KB', () => {
  assert.ok(statSync(new URL('../shared/pack-700.jpg', import.meta.url)).size < 200 * 1024);
});

test('prazo do presente: Natal até 25/12, festas até 04/01, nada depois; ?n=700 e anúncio antiban já veem festas', () => {
  for (const path of ['en/index.html', 'en/kit/index.html', 'es/index.html', 'it/index.html', 'pt/index.html']) {
    const html = read(path);
    const code = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((c) => c.includes('sem-presente'));
    assert.ok(code, path);
    const classAt = (iso, search = '') => {
      const classes = [];
      const RealDate = Date;
      class FakeDate extends RealDate { static now() { return RealDate.parse(iso); } }
      vm.runInNewContext(code, { document: { documentElement: { classList: { add: (name) => classes.push(name) } } }, location: { search }, Date: FakeDate });
      return classes.join(' ');
    };
    assert.equal(classAt('2026-12-17T12:00:00Z'), '', path);
    assert.equal(classAt('2026-12-17T12:00:00Z', '?n=700&utm_source=FB'), 'festas', path);
    // Anúncio de 300 com a frase antiban promete "until January 4" e chega sem ?n=700 (20/12/2026): quem diz é o nome dele no utm_content.
    const antibanAd = '?utm_source=FB&utm_content=a02.27+%C2%B7+v-selfie+%C2%B7+C1+cj1+%C2%B7+b07+antiban+%C2%B7+300+%C2%B7+%2412.99%7C120252&fbclid=x';
    assert.equal(classAt('2026-12-20T15:00:00Z', antibanAd), 'festas', path);
    assert.equal(classAt('2027-01-05T03:00:00Z', antibanAd), 'sem-presente', path);
    for (const other of ['?utm_content=campe%C3%A3+%238+loira', '?utm_term=antiban', '?utm_content=x&fbclid=antiban']) assert.equal(classAt('2026-12-20T15:00:00Z', other), '', `${path} ${other}`);
    assert.equal(classAt('2026-12-26T02:59:59Z'), '', path);
    assert.equal(classAt('2026-12-26T03:00:00Z'), 'festas', path);
    assert.equal(classAt('2027-01-05T02:59:59Z', '?n=700'), 'festas', path);
    assert.equal(classAt('2027-01-05T03:00:00Z', '?n=700'), 'sem-presente', path);
    assert.equal((html.match(/data-natal>/g) || []).length, (html.match(/data-festas>/g) || []).length, path);
    assert.doesNotMatch(html, /2026-12-26T03:00:00Z'\)\)\{var el/, `${path}: sobrou o corte antigo`);
  }
});

test('as páginas de obrigado guardam o presente até 04/01', () => {
  for (const lang of ['en', 'es', 'it', 'pt']) {
    const html = read(`${lang}/thank-you.html`);
    assert.match(html, /Date\.parse\('2027-01-05T03:00:00Z'\)/, lang);
    assert.doesNotMatch(html, /2026-12-26T03:00:00Z/, lang);
  }
});
