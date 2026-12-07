// Teste da variante /en/kit/ (teste de escada de 2 preços: Pack US$ 12,99 × Complete Kit US$ 47,90).
// Roda com: node tests/kit-pagina.test.mjs
// Cobre: todo arquivo local referenciado existe no disco (a página mora em /en/kit/, então nada relativo pode sobrar),
// o link do Kit sai de um único KIT_CHECKOUT_URL, o script de variante do checkout (FORCE) não sobrescreve o Kit,
// o order bump de vídeo saiu, noindex sem canonical, a soma dos preços riscados bate com o "worth" e nenhum claim de "700 image prompts".
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const kitPagePath = join(repoRoot, 'en/kit/index.html');
assert.ok(existsSync(kitPagePath), 'en/kit/index.html não existe');
const kitHtml = readFileSync(kitPagePath, 'utf8');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('ok -', name);
}

check('nenhum src/poster/srcset relativo (quebraria em /en/kit/)', () => {
  const relativeRefs = [...kitHtml.matchAll(/\b(?:src|poster)=["']([^"']+)["']/g)]
    .map((match) => match[1])
    .filter((ref) => !/^(https?:|\/|data:|#|\{)/.test(ref));
  assert.deepEqual(relativeRefs, []);
  const jsRelative = kitHtml.match(/['"](?:assets|newimages)\//g) || [];
  assert.equal(jsRelative.length, 0, 'caminho relativo dentro de JS');
});

check('todo arquivo local referenciado existe no disco', () => {
  const localRefs = [...kitHtml.matchAll(/\b(?:src|poster|href)=["'](\/[^/"'][^"']*)["']/g)].map((match) => match[1]);
  const jsRefs = [...kitHtml.matchAll(/'(\/en\/[^']+\.(?:jpe?g|webp|png|avif|mp4))'/g)].map((match) => match[1]);
  const missing = [];
  for (const ref of new Set([...localRefs, ...jsRefs])) {
    const cleanPath = decodeURIComponent(ref.split(/[?#]/)[0]);
    if (cleanPath.endsWith('/')) continue; // rota de página (vercel trailingSlash)
    if (!existsSync(join(repoRoot, cleanPath))) missing.push(ref);
  }
  assert.deepEqual(missing, []);
  assert.ok(localRefs.length > 20, 'esperava muitas referências locais (fotos, vídeos, scripts)');
});

check('KIT_CHECKOUT_URL declarado uma vez só e o link do Kit não aparece em outro lugar', () => {
  const declarations = kitHtml.match(/var KIT_CHECKOUT_URL\s*=\s*'([^']+)'/g) || [];
  assert.equal(declarations.length, 1);
  const kitUrl = /var KIT_CHECKOUT_URL\s*=\s*'([^']+)'/.exec(kitHtml)[1];
  assert.equal(kitHtml.split(kitUrl).length - 1, 1, 'URL do Kit repetida fora da constante');
  assert.match(kitHtml, /<a href="#offer" data-ckt="kit" class="offer-card featured kit-card"/);
});

check('link do Kit é o checkout de produção (PPU38CQI7RD), sem placeholder', () => {
  assert.ok(kitHtml.includes("var KIT_CHECKOUT_URL = 'https://checkout.centerpag.com/pay/PPU38CQI7RD';"));
  assert.ok(!kitHtml.includes('KIT_PENDENTE'), 'placeholder KIT_PENDENTE ainda na página');
});

check('página do Kit carrega o kit-comprador.js em modo kit (pós-compra sem upsell repetido)', () => {
  const tag = '<script src="/shared/kit-comprador.js?v=kit3" data-modo="kit"></script>';
  assert.equal(kitHtml.split(tag).length - 1, 1);
  assert.ok(kitHtml.indexOf(tag) < kitHtml.indexOf('</head>'));
});

check('testes A/B da /en/ (honesta e C12) contam a /en/kit/ à parte (pg-en-kit), sem misturar com a /en/', () => {
  assert.ok(kitHtml.includes('<script src="/shared/ab-honesta.js?v=hon1" data-pagina="pg-en-kit" '));
  assert.ok(kitHtml.includes('<script src="/shared/ab-head.js?v=c12a" data-pagina="pg-en-kit" '));
  assert.ok(!kitHtml.includes('data-pagina="pg-en"'));
});

check('clique no Kit manda ClickCheckout kit_4790 com 47.90 USD', () => {
  assert.ok(
    kitHtml.includes("fbq('trackCustom','ClickCheckout',{content_name:'Complete Kit',content_category:'kit_4790',value:47.90,currency:'USD'})")
  );
});

check('script FORCE de variante do checkout não sobrescreve o Kit e segue trocando o Pack', () => {
  const forceScript = /<script>\s*(\(function\(\)\{\s*\/\/ A = checkout atual[\s\S]*?\}\)\(\);)\s*<\/script>/.exec(kitHtml);
  assert.ok(forceScript, 'script FORCE não achado');
  const anchors = [
    { ckt: 'complete', href: 'https://checkout.centerpag.com/pay/QUALQUER' },
    { ckt: 'kit', href: 'https://checkout.centerpag.com/pay/KIT_TESTE' },
  ].map((spec) => ({
    href: spec.href,
    getAttribute(name) { return name === 'data-ckt' ? spec.ckt : null; },
    setAttribute(name, value) { if (name === 'href') this.href = value; },
  }));
  const storage = new Map();
  const sandbox = {
    window: {},
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    document: { querySelectorAll: (selector) => (selector === 'a[data-ckt]' ? anchors : []) },
    fbq: () => {},
    gtag: () => {},
    Math,
  };
  vm.runInNewContext(forceScript[1], sandbox);
  assert.equal(anchors[0].href, 'https://checkout.centerpag.com/pay/PPU38CQH30J', 'Pack deveria ir ao PPU38CQH30J');
  assert.equal(anchors[1].href, 'https://checkout.centerpag.com/pay/KIT_TESTE', 'o FORCE sobrescreveu o Kit');
});

check('o setter do Kit aponta todo a[data-ckt="kit"] para KIT_CHECKOUT_URL', () => {
  const setter = /<script>\s*\/\/ ÚNICO lugar[^\n]*\n([\s\S]*?)<\/script>/.exec(kitHtml);
  assert.ok(setter, 'script do Kit não achado');
  const kitAnchor = { href: '#offer', setAttribute(name, value) { if (name === 'href') this.href = value; } };
  const sandbox = { document: { querySelectorAll: (selector) => (selector === 'a[data-ckt="kit"]' ? [kitAnchor] : []) } };
  vm.runInNewContext(setter[1], sandbox);
  assert.equal(kitAnchor.href, sandbox.KIT_CHECKOUT_URL);
});

check('Pack continua no PPU38CQH30J e o bump de vídeo saiu', () => {
  assert.match(kitHtml, /<a href="https:\/\/checkout\.centerpag\.com\/pay\/PPU38CQH30J" data-ckt="complete" class="offer-card featured pack-card"/);
  assert.ok(!kitHtml.includes('id="video-bump"'), '#video-bump ainda na página');
  assert.ok(!kitHtml.includes('class="vbump"'));
});

check('CTAs e barra fixa seguem rolando até #offer', () => {
  assert.match(kitHtml, /<a href="#offer" id="stickyBuy"/);
  assert.ok((kitHtml.match(/<a href="#offer" class="cta-btn"/g) || []).length >= 3);
  assert.ok(kitHtml.includes('id="offer"'));
});

check('noindex e SEM canonical (noindex + canonical manda sinal contraditório ao Google e pode tirar a /en/ do índice)', () => {
  assert.ok(kitHtml.includes('<meta name="robots" content="noindex">'));
  assert.ok(!/<link[^>]+rel="canonical"/i.test(kitHtml), 'canonical junto com noindex');
  assert.ok(!/<base\b/i.test(kitHtml), '<base> quebra as âncoras #offer');
});

check('preços riscados do Kit somam o "worth $71.27" e o preço é $47.90', () => {
  const kitBlock = kitHtml.slice(kitHtml.indexOf('data-ckt="kit"'), kitHtml.indexOf('var KIT_CHECKOUT_URL'));
  const itemPrices = [...kitBlock.matchAll(/<s class="kit-was">\$([\d.]+)<\/s>/g)].map((match) => Number(match[1]));
  assert.equal(itemPrices.length, 5);
  const totalCents = itemPrices.reduce((sum, price) => sum + Math.round(price * 100), 0);
  assert.equal(totalCents, 7127);
  assert.ok(kitBlock.includes('worth <s>$71.27</s>'));
  assert.ok(kitBlock.includes('<p class="offer-price">$47.90 USD</p>'));
  assert.ok(kitBlock.includes('SAVE $23'));
});

check('sem claim de "700 image prompts"', () => {
  assert.ok(!/700\s*\+?\s*(?:\+18\s*)?image/i.test(kitHtml));
});

console.log(`\n${passed} verificações ok`);
