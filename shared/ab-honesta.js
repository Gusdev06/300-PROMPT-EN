/* A/B "landing honesta" do Pack 300+ (30/11/2026, TKT-433). 2º teste, INDEPENDENTE do C12 (ab-head.js): sorteio,
 * gravação e marcação próprios, então os dois cruzam em 4 grupos sem um mexer no outro.
 * A = texto que já está no ar. B = sem "tudo grátis"/"a IA é grátis": 300+ prompts + 38 gerações grátis no
 * The AI Model Lab, depois créditos ou plano. Os dois textos estão no HTML ([data-hon="a"] e [data-hon="b"]); o <style>
 * inline da página mostra a A por padrão e a classe hon-b no <html> troca. Este arquivo roda no <head>, antes da pintura,
 * então não pisca. Se ele não carregar, a página fica na A.
 *  - Sorteio 50/50 por visitante, fixo em localStorage (taml_ab_honesta = a|b). Sem localStorage, vale o sorteio da carga.
 *  - A variante vai em src (ab_honesta_a | ab_honesta_b) nos links de checkout, SÓ quando o link ainda não tem src:
 *    o src de afiliada (aff_CODIGO) manda, o utm_term é do C12 e as utm_* são da UTMify. A venda da Perfect Pay guarda o src.
 *  - Exposição e clique no checkout vão ao log do funis (POST /ab/honesta, sendBeacon): exposicao, cta.
 *  - QA: ?honesta=a ou ?honesta=b força a variante naquela carga, sem gravar, sem log e sem src.
 *  - Interruptor: MODO. 'ab' = teste 50/50 · 'a' = desliga (todo mundo na A, sem log e sem src) · 'b' = todo mundo na B.
 * Uso: tag síncrona no <head>, depois do <style> das variantes, com data-pagina="pg-en" e
 * data-endpoint="https://funis-production.up.railway.app/ab/honesta".
 */
(function () {
  'use strict';
  var MODO = 'ab';
  var STORAGE_KEY = 'taml_ab_honesta';
  var SRC_BY_VARIANT = { a: 'ab_honesta_a', b: 'ab_honesta_b' };
  var CHECKOUT_HOST = /(^|\.)(centerpag\.com|perfectpay\.com\.br|mycheckoutt\.com)$/;

  var script = document.currentScript;
  var root = document.documentElement;
  var pagina = ((script && script.getAttribute('data-pagina')) || 'pagina').replace(/[^a-z0-9_-]/gi, '').slice(0, 24);
  var endpoint = (script && script.getAttribute('data-endpoint')) || '';
  // O log do funis aceita pt|es|en (o mesmo validador do C12); it e in seguem separados pela página (pg-it, pg-in).
  var lang = String(root.getAttribute('lang') || 'en').slice(0, 2).toLowerCase();
  if (lang !== 'pt' && lang !== 'es') lang = 'en';

  function readStoredVariant() {
    try {
      var stored = localStorage.getItem(STORAGE_KEY);
      return stored === 'a' || stored === 'b' ? stored : '';
    } catch (e) { return ''; }
  }
  function storeVariant(value) {
    try { localStorage.setItem(STORAGE_KEY, value); } catch (e) { /* sem localStorage: vale o sorteio desta carga */ }
  }

  var forced = '';
  try { forced = String(new URLSearchParams(location.search).get('honesta') || '').toLowerCase(); } catch (e) { forced = ''; }
  var qa = forced === 'a' || forced === 'b';
  var testing = MODO === 'ab' && !qa;

  var variant;
  if (qa) variant = forced;
  else if (MODO === 'a' || MODO === 'b') variant = MODO;
  else {
    variant = readStoredVariant();
    if (!variant) {
      variant = Math.random() < 0.5 ? 'b' : 'a';
      storeVariant(variant);
    }
  }
  root.classList.add(variant === 'b' ? 'hon-b' : 'hon-a');
  window.tamlAbHonesta = { variant: variant, src: SRC_BY_VARIANT[variant], qa: qa, testing: testing };
  if (!testing) return;

  var sent = {};
  function beacon(evento) {
    if (!endpoint || sent[evento]) return;
    sent[evento] = true;
    try {
      // text/plain evita preflight; o log é só leitura do teste e nunca atrapalha a página
      var body = JSON.stringify({ evento: evento, variante: variant, pagina: pagina, lang: lang });
      if (navigator.sendBeacon) navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain' }));
      else fetch(endpoint, { method: 'POST', body: body, headers: { 'content-type': 'text/plain' }, keepalive: true });
    } catch (e) { /* sem rede: segue */ }
  }

  function checkoutUrlOf(anchor) {
    try {
      var href = anchor.getAttribute('href');
      if (!href || href.charAt(0) === '#') return null;
      var url = new URL(href, location.href);
      return CHECKOUT_HOST.test(url.hostname) ? url : null;
    } catch (e) { return null; }
  }
  function tagCheckout(anchor) {
    var url = checkoutUrlOf(anchor);
    if (!url || url.searchParams.get('src')) return;
    url.searchParams.set('src', SRC_BY_VARIANT[variant]);
    anchor.setAttribute('href', url.toString());
  }
  function tagAll() {
    var anchors = document.querySelectorAll('a[href]');
    for (var i = 0; i < anchors.length; i++) tagCheckout(anchors[i]);
  }
  function anchorOf(event) {
    var target = event.target;
    return target && target.closest ? target.closest('a[href]') : null;
  }
  function onTouch(event) {
    var anchor = anchorOf(event);
    if (anchor) tagCheckout(anchor);
  }
  function onClick(event) {
    var anchor = anchorOf(event);
    if (!anchor) return;
    tagCheckout(anchor);
    if (checkoutUrlOf(anchor)) beacon('cta');
  }

  function ready() { tagAll(); beacon('exposicao'); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
  window.addEventListener('load', tagAll);
  document.addEventListener('click', onClick, true);
  document.addEventListener('auxclick', onTouch, true);
  document.addEventListener('touchstart', onTouch, { capture: true, passive: true });
})();
