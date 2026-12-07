// Teste do shared/kit-comprador.js (escada 12,99/47,90): quem clicou no Complete Kit não vê upsell do que já tem.
// Roda com: node tests/kit-comprador.test.mjs
// Cobre: clique no Kit grava o cookie (domínio .promptsgoat.com, 2 h), clique no Pack apaga, upsell com o cookie consome e
// vai ao thank-you com a mesma query string, upsell sem o cookie fica, e as 2 páginas de upsell carregam o script no <head>.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const scriptCode = readFileSync(join(repoRoot, 'shared/kit-comprador.js'), 'utf8');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('ok -', name);
}

// Navegador mínimo: cookie como o document.cookie real (grava um por vez, lê "a=1; b=2"), location com replace e listeners.
function makeBrowser({ modo, hostname = 'www.promptsgoat.com', search = '', cookies = {} }) {
  const jar = new Map(Object.entries(cookies));
  const writes = [];
  const listeners = [];
  const replaced = [];
  const document = {
    currentScript: { getAttribute: (name) => (name === 'data-modo' ? modo : null) },
    get cookie() { return [...jar].map(([key, value]) => `${key}=${value}`).join('; '); },
    set cookie(raw) {
      writes.push(raw);
      const [pair, ...attrs] = raw.split(';').map((part) => part.trim());
      const [key, value] = pair.split('=');
      const maxAge = attrs.find((attr) => attr.startsWith('max-age='));
      if (maxAge && Number(maxAge.split('=')[1]) <= 0) jar.delete(key);
      else jar.set(key, value);
    },
    addEventListener: (type, handler, capture) => listeners.push({ type, handler, capture }),
  };
  const location = { hostname, protocol: 'https:', search, replace: (url) => replaced.push(url) };
  const window = {};
  vm.runInNewContext(scriptCode, { window, document, location });
  return { jar, writes, listeners, replaced, window };
}
const clickOn = (browser, ckt, type = 'click') => {
  const link = { getAttribute: (name) => (name === 'data-ckt' ? ckt : null) };
  const target = { closest: (selector) => (selector === 'a[data-ckt]' ? link : null) };
  for (const listener of browser.listeners.filter((item) => item.type === type)) listener.handler({ target });
};

check('na página do kit, clique no Kit grava pg_kit=1 por 24 h no domínio .promptsgoat.com', () => {
  const browser = makeBrowser({ modo: 'kit' });
  assert.deepEqual(browser.listeners.map((item) => item.type).sort(), ['auxclick', 'click', 'contextmenu']);
  assert.ok(browser.listeners.every((item) => item.capture === true), 'listeners em captura (antes de qualquer stopPropagation da página)');
  clickOn(browser, 'kit');
  assert.equal(browser.jar.get('pg_kit'), '1');
  const write = browser.writes.at(-1);
  assert.match(write, /max-age=86400/);
  assert.match(write, /domain=\.promptsgoat\.com/);
  assert.match(write, /path=\//);
  assert.match(write, /Secure/);
});

check('clique no Pack (ou outro plano) apaga o cookie: quem desistiu do Kit e levou o Pack vê os upsells', () => {
  const browser = makeBrowser({ modo: 'kit', cookies: { pg_kit: '1' } });
  clickOn(browser, 'complete');
  assert.equal(browser.jar.has('pg_kit'), false);
});

check('abrir em nova aba (botão do meio = auxclick, toque longo/botão direito = contextmenu) também marca e limpa', () => {
  const browser = makeBrowser({ modo: 'kit' });
  clickOn(browser, 'kit', 'auxclick');
  assert.equal(browser.jar.get('pg_kit'), '1');
  clickOn(browser, 'complete', 'contextmenu');
  assert.equal(browser.jar.has('pg_kit'), false);
  clickOn(browser, 'kit', 'contextmenu');
  assert.equal(browser.jar.get('pg_kit'), '1');
});

check('na /en/ (modo limpar) o cookie do Kit é apagado e nada redireciona', () => {
  const browser = makeBrowser({ modo: 'limpar', cookies: { pg_kit: '1' } });
  assert.equal(browser.jar.has('pg_kit'), false);
  assert.deepEqual(browser.replaced, []);
  assert.equal(browser.listeners.length, 0);
  const clean = makeBrowser({ modo: 'limpar' });
  assert.equal(clean.writes.length, 0, 'sem cookie não escreve nada');
});

check('clique fora de a[data-ckt] não mexe no cookie', () => {
  const browser = makeBrowser({ modo: 'kit' });
  for (const listener of browser.listeners) listener.handler({ target: { closest: () => null } });
  assert.equal(browser.writes.length, 0);
});

check('fora do promptsgoat.com (preview da Vercel) o cookie sai sem domain (senão o navegador recusa)', () => {
  const browser = makeBrowser({ modo: 'kit', hostname: 'promptgoat-git-x.vercel.app' });
  clickOn(browser, 'kit');
  assert.doesNotMatch(browser.writes.at(-1), /domain=/);
});

check('upsell com o cookie: consome e vai ao thank-you com a mesma query string', () => {
  const browser = makeBrowser({ modo: 'upsell', search: '?email=a%40b.com&utm_source=FB', cookies: { pg_kit: '1' } });
  assert.deepEqual(browser.replaced, ['/en/thank-you.html?email=a%40b.com&utm_source=FB&kit=1']);
  assert.equal(browser.jar.has('pg_kit'), false, 'cookie tem de ser consumido (compra seguinte do Pack vê os upsells)');
});

check('upsell com o cookie e sem query: vai ao thank-you com kit=1', () => {
  const browser = makeBrowser({ modo: 'upsell', search: '', cookies: { pg_kit: '1' } });
  assert.deepEqual(browser.replaced, ['/en/thank-you.html?kit=1']);
});

check('upsell sem o cookie (comprador do Pack): fica na página', () => {
  const browser = makeBrowser({ modo: 'upsell', cookies: { outro: 'x' } });
  assert.deepEqual(browser.replaced, []);
});

check('cookie com outro valor não conta como Kit', () => {
  const browser = makeBrowser({ modo: 'upsell', cookies: { pg_kit: '0' } });
  assert.deepEqual(browser.replaced, []);
});

check('as 2 páginas de upsell carregam o script em modo upsell dentro do <head>, antes das UTMs', () => {
  for (const page of ['en/upsell-account-shield.html', 'en/upsell-facial-consistency.html']) {
    const html = readFileSync(join(repoRoot, page), 'utf8');
    const tag = '<script src="/shared/kit-comprador.js?v=kit3" data-modo="upsell"></script>';
    assert.equal(html.split(tag).length - 1, 1, `${page} sem a tag (ou repetida)`);
    assert.ok(html.indexOf(tag) < html.indexOf('</head>'), `${page}: tag fora do <head>`);
    assert.ok(html.indexOf(tag) < html.indexOf('ref-origem.js'), `${page}: tag depois dos scripts de rastreio`);
  }
});

check('a /en/ (Pack) carrega o script em modo limpar no <head>', () => {
  const html = readFileSync(join(repoRoot, 'en/index.html'), 'utf8');
  const tag = '<script src="/shared/kit-comprador.js?v=kit3" data-modo="limpar"></script>';
  assert.equal(html.split(tag).length - 1, 1);
  assert.ok(html.indexOf(tag) < html.indexOf('</head>'));
});

console.log(`\n${passed} verificações ok`);
