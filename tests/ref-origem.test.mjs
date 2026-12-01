// Teste do shared/ref-origem.js (TKT-374). Roda com: node tests/ref-origem.test.mjs
// Carrega o script num vm com window/document/history falsos: cobre a FIXTURE do contrato (igual nos 5 repos),
// o caso com UTM (não mexe), o caso sem referrer (não mexe) e os A/B vivos (src e utm_term intactos).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const scriptPath = fileURLToPath(new URL('../shared/ref-origem.js', import.meta.url));
const scriptSource = readFileSync(scriptPath, 'utf8');

function runPage({ search = '', referrer = '', pathname = '/en/', hash = '' } = {}) {
  const replaceCalls = [];
  const fakeWindow = {
    location: { search, pathname, hash },
    document: { referrer },
    history: {
      state: null,
      replaceState(state, title, url) { replaceCalls.push(url); },
    },
  };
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

const failed = results.filter(([ok]) => !ok);
for (const [ok, name, message] of results) {
  process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${name}${message ? ` :: ${message}` : ''}\n`);
}
process.stdout.write(`\n${results.length - failed.length}/${results.length} passaram\n`);
process.exit(failed.length ? 1 : 0);
