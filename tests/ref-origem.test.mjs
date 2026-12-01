// Teste do shared/ref-origem.js (TKT-374). Roda com: node tests/ref-origem.test.mjs
// Carrega o script num vm com window/document/history falsos: cobre a FIXTURE do contrato (igual nos 5 repos),
// o caso com UTM (não mexe), o caso sem referrer (não mexe), os A/B vivos (src e utm_term intactos) e a volta sem
// parâmetro de quem já tem origem guardada pela UTMify no localStorage (válida = não mexe; vencida = deriva).
// Integração opcional com a UTMify real: UTMIFY_JS=<caminho do latest.js baixado> node tests/ref-origem.test.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const scriptPath = fileURLToPath(new URL('../shared/ref-origem.js', import.meta.url));
const scriptSource = readFileSync(scriptPath, 'utf8');

// localStorage falso no formato da UTMify (chave + chave_exp em ISO). storageMode: 'ok' | 'throws' | 'absent'.
function createFakeStorage(initialEntries = {}) {
  const entries = new Map(Object.entries(initialEntries));
  return {
    entries,
    getItem(key) { return entries.has(key) ? entries.get(key) : null; },
    setItem(key, value) { entries.set(key, String(value)); },
    removeItem(key) { entries.delete(key); },
  };
}

const IN_FIVE_DAYS = new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString();
const TWO_DAYS_AGO = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();

function runPage({ search = '', referrer = '', pathname = '/en/', hash = '', storage = {}, storageMode = 'ok' } = {}) {
  const replaceCalls = [];
  const fakeWindow = {
    location: { search, pathname, hash },
    document: { referrer },
    history: {
      state: null,
      replaceState(state, title, url) { replaceCalls.push(url); },
    },
  };
  if (storageMode === 'ok') fakeWindow.localStorage = createFakeStorage(storage);
  if (storageMode === 'throws') {
    Object.defineProperty(fakeWindow, 'localStorage', { get() { throw new Error('SecurityError: storage bloqueado'); } });
  }
  const context = vm.createContext({ window: fakeWindow, URL, encodeURIComponent, String });
  vm.runInContext(scriptSource, context, { filename: 'ref-origem.js' });
  return { replaceCalls, api: fakeWindow.TAML_REF_ORIGEM };
}

const FIXTURE = [
  ['https://t.co/abc', 'x'],
  ['https://x.com/i', 'x'],
  ['https://www.reddit.com/r/a', 'reddit'],
  ['https://out.reddit.com/', 'reddit'],
  ['https://t.me/theaimodelab', 'telegram'],
  ['https://bsky.app/', 'bluesky'],
  ['https://l.instagram.com/', 'ig'],
  ['https://lm.facebook.com/', 'facebook'],
  ['https://www.youtube.com/', 'youtube'],
  ['https://m.youtube.com/watch', 'youtube'],
  ['https://www.google.com/', 'google'],
  ['https://www.google.com.br/', 'google'],
  ['https://accounts.google.com/o', null],
  ['https://gemini.google.com/app', 'gemini'],
  ['https://chatgpt.com/', 'chatgpt.com'],
  ['https://www.perplexity.ai/', 'perplexity'],
  ['https://search.brave.com/', 'brave'],
  ['https://nsfwaitool.com/x', 'nsfwaitool.com'],
  ['https://www.theaimodelab.com/en', null],
  ['https://assets.theaimodelab.com/bio', null],
  ['https://www.promptsgoat.com/en/', null],
  ['https://checkout.centerpag.com/pay/X', null],
  ['', null],
  ['android-app://com.google.android.gm/', null],
  ['not a url', null],
];

const results = [];
function check(name, fn) {
  try { fn(); results.push([true, name]); } catch (error) { results.push([false, name, error.message]); }
}

const { api } = runPage();
check('API exposta com sourceFromReferrer e medium referral', () => {
  assert.equal(typeof api.sourceFromReferrer, 'function');
  assert.equal(api.REFERRAL_MEDIUM, 'referral');
  assert.equal(api.MODO, 'on');
});

for (const [referrer, expected] of FIXTURE) {
  check(`fixture ${JSON.stringify(referrer)} -> ${expected}`, () => {
    assert.equal(api.sourceFromReferrer(referrer), expected);
  });
}

check('sem parâmetro + referrer do YouTube: acrescenta utm_source=youtube&utm_medium=referral', () => {
  const { replaceCalls } = runPage({ referrer: 'https://www.youtube.com/watch?v=1', hash: '#oferta' });
  assert.deepEqual(replaceCalls, ['/en/?utm_source=youtube&utm_medium=referral#oferta']);
});

check('parâmetro que não é de origem (?honesta=b) é mantido e recebe as UTMs depois', () => {
  const { replaceCalls } = runPage({ search: '?honesta=b', referrer: 'https://nsfwaitool.com/x' });
  assert.deepEqual(replaceCalls, ['/en/?honesta=b&utm_source=nsfwaitool.com&utm_medium=referral']);
});

const URLS_QUE_NAO_MEXEM = [
  ['UTM real (anúncio da Meta)', '?utm_source=FB&utm_medium=paid&utm_campaign=c1'],
  ['fbclid', '?fbclid=abc'],
  ['gclid', '?gclid=abc'],
  ['ttclid', '?ttclid=abc'],
  ['src de afiliada', '?src=aff_CODIGO'],
  ['src do A/B honesta', '?src=ab_honesta_a'],
  ['utm_term do C12', '?utm_term=ab_head_b'],
  ['ref', '?ref=amiga'],
  ['aff', '?aff=X1'],
  ['convite', '?convite=abc'],
  ['xcod da UTMify', '?xcod=abc'],
  ['utm_source vazio também conta como marcado', '?utm_source='],
];
for (const [name, search] of URLS_QUE_NAO_MEXEM) {
  check(`com ${name}: não mexe na URL`, () => {
    const { replaceCalls } = runPage({ search, referrer: 'https://www.youtube.com/' });
    assert.deepEqual(replaceCalls, []);
  });
}

// Achado do revisor (30/11): a UTMify guarda utm_*, xcod e src por 7 dias e lê a URL ANTES do storage.
// Quem veio do anúncio e volta sem parâmetro (Google, bio do IG, YouTube, link de e-mail) tem de seguir como Meta.
const META_GUARDADA = {
  utm_source: 'FB', utm_source_exp: IN_FIVE_DAYS,
  utm_medium: 'paid', utm_medium_exp: IN_FIVE_DAYS,
  utm_campaign: 'Camp|123', utm_campaign_exp: IN_FIVE_DAYS,
  utm_content: 'Ad|456', utm_content_exp: IN_FIVE_DAYS,
};
for (const referrer of ['https://www.google.com/', 'https://l.instagram.com/', 'https://www.youtube.com/', 'https://outlook.live.com/mail/0/']) {
  check(`volta sem parâmetro com UTM da Meta guardada e válida (${referrer}): não mexe`, () => {
    assert.deepEqual(runPage({ referrer, storage: META_GUARDADA }).replaceCalls, []);
  });
}
for (const storedKey of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'xcod', 'src']) {
  check(`só ${storedKey} guardado e válido: não mexe`, () => {
    const storage = { [storedKey]: 'qualquer', [`${storedKey}_exp`]: IN_FIVE_DAYS };
    assert.deepEqual(runPage({ referrer: 'https://www.google.com/', storage }).replaceCalls, []);
  });
}
check('src de afiliada guardado e válido (aff_CODIGO): não mexe, comissão preservada', () => {
  const storage = { src: 'aff_CODIGO', src_exp: IN_FIVE_DAYS };
  assert.deepEqual(runPage({ referrer: 'https://www.youtube.com/', storage }).replaceCalls, []);
});
check('UTM guardada mas vencida: deriva do referrer', () => {
  const storage = { utm_source: 'FB', utm_source_exp: TWO_DAYS_AGO, utm_campaign: 'Camp|123', utm_campaign_exp: TWO_DAYS_AGO };
  assert.deepEqual(runPage({ referrer: 'https://www.google.com/', storage }).replaceCalls, ['/en/?utm_source=google&utm_medium=referral']);
});
check('UTM guardada sem _exp (a UTMify trata como vencida): deriva', () => {
  const storage = { utm_source: 'FB' };
  assert.deepEqual(runPage({ referrer: 'https://www.google.com/', storage }).replaceCalls, ['/en/?utm_source=google&utm_medium=referral']);
});
check('_exp ilegível: a UTMify ainda usa o valor guardado, então não mexe', () => {
  const storage = { utm_source: 'FB', utm_source_exp: 'lixo' };
  assert.deepEqual(runPage({ referrer: 'https://www.google.com/', storage }).replaceCalls, []);
});
check('valor vazio guardado com _exp válido: não conta, deriva', () => {
  const storage = { utm_source: '', utm_source_exp: IN_FIVE_DAYS };
  assert.deepEqual(runPage({ referrer: 'https://www.google.com/', storage }).replaceCalls, ['/en/?utm_source=google&utm_medium=referral']);
});
check('chave que a UTMify não guarda (lead) não bloqueia: deriva', () => {
  const storage = { lead: 'abc', lead_exp: IN_FIVE_DAYS };
  assert.deepEqual(runPage({ referrer: 'https://www.google.com/', storage }).replaceCalls, ['/en/?utm_source=google&utm_medium=referral']);
});
check('localStorage que explode no acesso: segue só pela URL (deriva) sem derrubar a página', () => {
  const { replaceCalls, api } = runPage({ referrer: 'https://www.google.com/', storageMode: 'throws' });
  assert.deepEqual(replaceCalls, ['/en/?utm_source=google&utm_medium=referral']);
  assert.equal(typeof api.sourceFromReferrer, 'function');
});
check('sem localStorage: segue só pela URL (deriva)', () => {
  assert.deepEqual(runPage({ referrer: 'https://www.google.com/', storageMode: 'absent' }).replaceCalls, ['/en/?utm_source=google&utm_medium=referral']);
});

check('sem referrer: não mexe', () => {
  assert.deepEqual(runPage({ referrer: '' }).replaceCalls, []);
});
check('referrer da própria casa (checkout): não mexe', () => {
  assert.deepEqual(runPage({ referrer: 'https://checkout.centerpag.com/pay/PPU38CQH30M' }).replaceCalls, []);
});

check("MODO='off': não mexe", () => {
  const offSource = scriptSource.replace("var MODO = 'on';", "var MODO = 'off';");
  assert.notEqual(offSource, scriptSource, 'interruptor MODO não encontrado no arquivo');
  const replaceCalls = [];
  const fakeWindow = {
    location: { search: '', pathname: '/en/', hash: '' },
    document: { referrer: 'https://www.youtube.com/' },
    history: { state: null, replaceState(s, t, url) { replaceCalls.push(url); } },
  };
  vm.runInContext(offSource, vm.createContext({ window: fakeWindow, URL, encodeURIComponent, String }));
  assert.deepEqual(replaceCalls, []);
});

check('history.replaceState que explode não derruba a página', () => {
  const fakeWindow = {
    location: { search: '', pathname: '/en/', hash: '' },
    document: { referrer: 'https://www.youtube.com/' },
    history: { state: null, replaceState() { throw new Error('SecurityError'); } },
  };
  vm.runInContext(scriptSource, vm.createContext({ window: fakeWindow, URL, encodeURIComponent, String }));
  assert.equal(typeof fakeWindow.TAML_REF_ORIGEM.sourceFromReferrer, 'function');
});

check('sintaxe ES5: sem let/const/arrow/template no arquivo do navegador', () => {
  const codeOnly = scriptSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(codeOnly, /\b(let|const)\s|=>|`/);
});

// Integração opcional: roda o ref-origem.js e DEPOIS o latest.js real da UTMify no mesmo navegador falso e confere o
// link do checkout que ela monta (window.utmParams). O latest.js não vai para o repo (código de terceiro); passe o
// caminho de uma cópia baixada em UTMIFY_JS. Sem a variável, os casos abaixo não rodam (aparece "pulado").
function browseWithUtmify(utmifySource, { search = '', referrer = '', storage = {} } = {}) {
  const fakeStorage = createFakeStorage(storage);
  const checkoutLink = { href: 'https://checkout.centerpag.com/pay/PPU38CQH30M', classList: { contains: () => false } };
  const fakeLocation = {
    search, pathname: '/en/', hash: '', hostname: 'www.promptsgoat.com',
    get href() { return `https://www.promptsgoat.com${this.pathname}${this.search}`; },
  };
  const fakeGlobal = {
    location: fakeLocation, localStorage: fakeStorage, URL, URLSearchParams,
    document: { referrer, readyState: 'complete', body: {}, querySelectorAll: (selector) => (selector === 'a' ? [checkoutLink] : []), querySelector: () => null },
    history: {
      state: null,
      replaceState(state, title, url) {
        const parsed = new URL(url, 'https://www.promptsgoat.com');
        fakeLocation.pathname = parsed.pathname;
        fakeLocation.search = parsed.search;
      },
    },
    MutationObserver: class { observe() {} }, Node: { ELEMENT_NODE: 1 }, setTimeout: () => 0, addEventListener() {}, open() {},
    navigator: { userAgent: 'node' },
  };
  fakeGlobal.window = fakeGlobal;
  fakeGlobal.self = fakeGlobal;
  const context = vm.createContext(fakeGlobal);
  vm.runInContext(scriptSource, context, { filename: 'ref-origem.js' });
  vm.runInContext(utmifySource, context, { filename: 'utmify-latest.js' });
  const checkoutParams = new URL(checkoutLink.href).searchParams;
  return { checkoutParams, storage: fakeStorage };
}

const utmifyPath = process.env.UTMIFY_JS;
if (utmifyPath) {
  const utmifySource = readFileSync(utmifyPath, 'utf8');
  check('UTMify real: 1ª visita sem parâmetro vinda do YouTube leva utm_source=youtube e utm_medium=referral ao checkout', () => {
    const { checkoutParams } = browseWithUtmify(utmifySource, { referrer: 'https://www.youtube.com/watch?v=1' });
    assert.equal(checkoutParams.get('utm_source'), 'youtube');
    assert.equal(checkoutParams.get('utm_medium'), 'referral');
  });
  check('UTMify real: sem referrer continua "organic" (nada muda)', () => {
    const { checkoutParams } = browseWithUtmify(utmifySource, {});
    assert.equal(checkoutParams.get('utm_source'), 'organic');
  });
  check('UTMify real: anúncio da Meta na URL leva FB, campanha e utm_term intactos', () => {
    const { checkoutParams } = browseWithUtmify(utmifySource, {
      search: '?utm_source=FB&utm_medium=paid&utm_campaign=Camp%7C123&utm_content=Ad%7C456&utm_term=ab_head_b&fbclid=abc',
      referrer: 'https://l.facebook.com/',
    });
    assert.equal(checkoutParams.get('utm_source'), 'FB');
    assert.equal(checkoutParams.get('utm_campaign'), 'Camp|123');
    assert.equal(checkoutParams.get('utm_term'), 'ab_head_b');
  });
  check('UTMify real: volta pelo Google com a Meta guardada e válida segue FB, sem mistura, storage intacto', () => {
    const { checkoutParams, storage } = browseWithUtmify(utmifySource, { referrer: 'https://www.google.com/', storage: META_GUARDADA });
    assert.equal(checkoutParams.get('utm_source'), 'FB');
    assert.equal(checkoutParams.get('utm_medium'), 'paid');
    assert.equal(checkoutParams.get('utm_campaign'), 'Camp|123');
    assert.equal(checkoutParams.get('utm_content'), 'Ad|456');
    assert.equal(storage.getItem('utm_source'), 'FB');
  });
  check('UTMify real: Meta guardada mas vencida + Google = google/referral', () => {
    const expired = Object.fromEntries(Object.entries(META_GUARDADA).map(([key, value]) => [key, key.endsWith('_exp') ? TWO_DAYS_AGO : value]));
    const { checkoutParams } = browseWithUtmify(utmifySource, { referrer: 'https://www.google.com/', storage: expired });
    assert.equal(checkoutParams.get('utm_source'), 'google');
    assert.equal(checkoutParams.get('utm_medium'), 'referral');
    assert.equal(checkoutParams.get('utm_campaign'), '');
  });
  check('UTMify real: src da afiliada guardado e válido segue no checkout, sem utm_source derivado', () => {
    const { checkoutParams } = browseWithUtmify(utmifySource, {
      referrer: 'https://www.youtube.com/', storage: { src: 'aff_CODIGO', src_exp: IN_FIVE_DAYS },
    });
    assert.equal(checkoutParams.get('src'), 'aff_CODIGO');
    assert.notEqual(checkoutParams.get('utm_source'), 'youtube');
  });
} else {
  process.stdout.write('pulado: integração com a UTMify real (defina UTMIFY_JS=<caminho do latest.js>)\n');
}

const failed = results.filter(([ok]) => !ok);
for (const [ok, name, message] of results) {
  process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${name}${message ? ` :: ${message}` : ''}\n`);
}
process.stdout.write(`\n${results.length - failed.length}/${results.length} passaram\n`);
process.exit(failed.length ? 1 : 0);
