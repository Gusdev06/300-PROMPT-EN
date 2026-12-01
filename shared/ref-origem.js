/* Origem pelo referrer (30/11/2026, TKT-374). Contrato idêntico nos 5 repos (web, API, cockpit, funis, promptsgoat).
 * Fato medido: dos cadastros sem utm_source, mais da metade tem referrer (youtube, google, nsfwaitool.com...). A UTMify só
 * grava utm_source="organic" quando a página não tem NENHUM parâmetro; a rede real só existe no document.referrer.
 * Este arquivo roda SÍNCRONO no <head>, ANTES da UTMify: se a URL não tem nenhum parâmetro de origem (utm_, src, click id,
 * ref/aff/convite) e o referrer é de fora, acrescenta utm_source=<rede derivada do host>&utm_medium=referral na URL
 * (history.replaceState, sem recarregar). A UTMify então lê essas UTMs e leva ao checkout no lugar de "organic".
 *  - UTM real sempre vence: com qualquer parâmetro na URL, nada muda (anúncio da Meta chega com utm_ e fbclid).
 *  - Também não mexe quando a UTMify já guardou origem válida no localStorage (ela guarda utm_*, xcod e src por 7 dias,
 *    chave + chave_exp, e lê a URL ANTES do storage): quem veio do anúncio e volta sem parâmetro segue contando como Meta.
 *  - Nunca mexe em src (A/B honesta, afiliada aff_CODIGO) nem em utm_term (A/B do C12).
 *  - Interruptor: MODO. 'on' = liga · 'off' = desliga (a página fica como antes).
 */
(function (global) {
  'use strict';
  var MODO = 'on';

  var OWN_HOSTS = /(^|\.)(theaimodelab\.com|promptsgoat\.com|funvmake\.com|up\.railway\.app|centerpag\.com|perfectpay\.com\.br|cakto\.com\.br|mycheckoutt\.com|vercel\.app|localhost)$/;
  var IGNORED_HOSTS = /^(accounts|mail|myaccount)\.google\.[a-z.]+$/;
  var REFERRER_RULES = [
    [/(^|\.)(t\.co|x\.com|twitter\.com)$/, 'x'],
    [/(^|\.)(reddit\.com|redd\.it)$/, 'reddit'],
    [/(^|\.)(t\.me|telegram\.org|telegram\.me)$/, 'telegram'],
    [/(^|\.)(bsky\.app|bsky\.social)$/, 'bluesky'],
    [/(^|\.)instagram\.com$/, 'ig'],
    [/(^|\.)(facebook\.com|fb\.com|messenger\.com)$/, 'facebook'],
    [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
    [/(^|\.)tiktok\.com$/, 'tiktok'],
    [/(^|\.)(pinterest\.[a-z.]+|pin\.it)$/, 'pinterest'],
    [/(^|\.)(chatgpt\.com|chat\.openai\.com)$/, 'chatgpt.com'],
    [/(^|\.)perplexity\.ai$/, 'perplexity'],
    [/^gemini\.google\.com$/, 'gemini'],
    [/^copilot\.microsoft\.com$/, 'copilot'],
    [/(^|\.)claude\.ai$/, 'claude'],
    [/(^|\.)grok\.com$/, 'grok'],
    [/(^|\.)deepseek\.com$/, 'deepseek'],
    [/(^|\.)bing\.com$/, 'bing'],
    [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
    [/^search\.brave\.com$/, 'brave'],
    [/(^|\.)yahoo\.com$/, 'yahoo'],
    [/(^|\.)yandex\.[a-z.]+$/, 'yandex'],
    [/(^|\.)ecosia\.org$/, 'ecosia'],
    [/(^|\.)google\.[a-z.]+$/, 'google']
  ];
  var REFERRAL_MEDIUM = 'referral';
  // Qualquer um destes na URL = a origem já está marcada (anúncio, A/B, afiliada, convite): não mexe.
  // xcod e sck também contam porque a UTMify os trata como parâmetro de origem.
  var ORIGIN_PARAMS = /(^|[?&])(utm_source|utm_medium|utm_campaign|utm_content|utm_term|src|fbclid|gclid|ttclid|ref|aff|convite|xcod|sck)(=|&|$)/i;
  // Mesma lista que a UTMify persiste (window.paramsList do latest.js, lido em 30/11).
  var UTMIFY_STORED_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'xcod', 'src'];

  function sourceFromReferrer(referrer) {
    if (!referrer || typeof referrer !== 'string') return null;
    var url;
    try { url = new URL(referrer); } catch (e) { return null; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    var host = String(url.hostname || '').toLowerCase();
    if (!host || OWN_HOSTS.test(host) || IGNORED_HOSTS.test(host)) return null;
    for (var i = 0; i < REFERRER_RULES.length; i++) {
      if (REFERRER_RULES[i][0].test(host)) return REFERRER_RULES[i][1];
    }
    var clean = host.replace(/^(www|m|l|lm|mobile|out|old)\./, '').replace(/[^a-z0-9.-]/g, '').slice(0, 60);
    return clean || null;
  }

  // true = a UTMify ainda tem alguma origem guardada e não vencida. Regra de validade copiada dela (s() do latest.js):
  // _exp ausente ou no passado = vencido; _exp ilegível conta como válido lá (Invalid Date < agora é false), então aqui
  // também. Storage bloqueado, ausente ou que explode = false (segue só pela URL, como antes).
  function hasStoredUtmifyOrigin() {
    var storage;
    try { storage = global.localStorage; } catch (e) { return false; }
    if (!storage || typeof storage.getItem !== 'function') return false;
    var now = new Date();
    for (var i = 0; i < UTMIFY_STORED_KEYS.length; i++) {
      try {
        var key = UTMIFY_STORED_KEYS[i];
        var value = storage.getItem(key);
        if (!value) continue;
        var expiresAt = storage.getItem(key + '_exp');
        if (!expiresAt) continue;
        if (new Date(expiresAt) < now) continue;
        return true;
      } catch (e) { /* chave ilegível: tenta a próxima */ }
    }
    return false;
  }

  function applyReferrerOrigin() {
    if (MODO !== 'on') return;
    var location = global.location;
    var history = global.history;
    if (!location || !history || typeof history.replaceState !== 'function') return;
    var search = String(location.search || '');
    if (ORIGIN_PARAMS.test(search)) return;
    if (hasStoredUtmifyOrigin()) return;
    var source = sourceFromReferrer(global.document && global.document.referrer);
    if (!source) return;
    var added = 'utm_source=' + encodeURIComponent(source) + '&utm_medium=' + REFERRAL_MEDIUM;
    var newSearch = search && search !== '?' ? search + '&' + added : '?' + added;
    history.replaceState(history.state, '', String(location.pathname || '/') + newSearch + String(location.hash || ''));
  }

  try {
    applyReferrerOrigin();
  } catch (e) { /* falha aqui nunca pode derrubar a página nem a UTMify */ }

  // Exposto só para teste e leitura no console; não muda nada sozinho.
  try {
    global.TAML_REF_ORIGEM = { sourceFromReferrer: sourceFromReferrer, REFERRAL_MEDIUM: REFERRAL_MEDIUM, MODO: MODO };
  } catch (e) { /* janela congelada: segue sem expor */ }
})(window);
