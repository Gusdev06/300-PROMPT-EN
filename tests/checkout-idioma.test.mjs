// Checkout de /en na língua do navegador (15/12/2026): es e fr ganham ?lang=, o resto segue a regra do IP.
//   node --test tests/checkout-idioma.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../en/index.html', import.meta.url), 'utf8');
const checkoutScript = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((code) => code.includes('CKT_IDIOMA'));

function checkoutLinkFor(languages, code = checkoutScript) {
  const attributes = { 'data-ckt': 'complete', href: 'https://checkout.centerpag.com/pay/PPU38CQH30J' };
  const link = { getAttribute: (name) => attributes[name], setAttribute: (name, value) => { attributes[name] = value; } };
  const window = {};
  vm.runInNewContext(code, {
    window, navigator: { languages, language: languages[0] }, localStorage: { getItem: () => null, setItem() {} },
    document: { querySelectorAll: () => [link] }, fbq() {}, gtag() {}, Math,
  });
  return attributes.href;
}

const PACK = 'https://checkout.centerpag.com/pay/PPU38CQH30J';

test('espanhol e francês abrem o mesmo checkout na língua da cliente', () => {
  assert.equal(checkoutLinkFor(['es-MX', 'en']), `${PACK}?lang=es`);
  assert.equal(checkoutLinkFor(['es-ES']), `${PACK}?lang=es`);
  assert.equal(checkoutLinkFor(['fr-FR']), `${PACK}?lang=fr`);
});

test('as outras línguas e o navegador sem língua seguem no link de sempre', () => {
  for (const languages of [['en-US', 'es'], ['pt-BR'], ['de-DE'], ['it-IT'], []]) assert.equal(checkoutLinkFor(languages), PACK);
});

test("CKT_IDIOMA='off' desliga para todo mundo", () => {
  assert.equal(checkoutLinkFor(['es-MX'], checkoutScript.replace("CKT_IDIOMA='on'", "CKT_IDIOMA='off'")), PACK);
});
