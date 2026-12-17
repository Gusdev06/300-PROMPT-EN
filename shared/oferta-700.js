/* Oferta "700 prompts" (dono 16/12/2026: "foque nas campanhas que funcionavam das 300 prompts, porém mude agora pra 700").
 * O anúncio com 700 na placa abre /en/ ou /es/ com ?n=700 e a página inteira passa a dizer 700. Sem ?n=700 nada muda.
 * 700+ é verdade: a biblioteca da plataforma, que a compradora abre na página de obrigado, tinha 717 prompts ativos em
 * 16/12/2026 (364 de foto, 189 de vídeo, 86 de movimento, 78 de foto para vídeo). Nunca "700 fotos".
 *  - Roda síncrono no <head>: um MutationObserver troca o texto enquanto a página é montada, então o "300+" não pisca.
 *    Pega também o título que o A/B C12 reescreve depois do <h1>.
 *  - Onde o 300 é o pack que vai por e-mail, a frase explica os dois (FRASES); o resto é só o número.
 *  - O banner da oferta tem "300+" na arte: entra a mesma arte com 700 (/shared/pack-700.jpg).
 *  - O prazo (Natal ou festas) não é daqui: é o par data-natal/data-festas do <head> de cada página.
 *  - Interruptor: MODO. 'on' = liga · 'off' = a página fica no 300 mesmo com ?n=700.
 * Uso: <script src="/shared/oferta-700.js?v=700a"></script> no <head>, sem async nem defer.
 */
(function () {
  'use strict';
  var MODO = 'on';
  var NUMERO_NO_LINK = /[?&]n=700(?:&|$)/;
  var BANNER = { de: /geraew-ai/, para: '/shared/pack-700.jpg' };
  var FRASES = [
    // EN
    [/300\+\s+proven \+18 prompts organized by category/g, '700+ proven +18 prompts for photo, video and motion, organized by category'],
    [/300\+\s+ready-to-use \+18 prompts to copy and paste, organized/g, '700+ ready-to-use +18 prompts for photo, video and motion, to copy and paste, organized'],
    [/with the 300\+\s+prompts in copy-paste format/g, 'with the 300-prompt pack in copy-paste format, the full library of 700+ prompts inside your account'],
    [/300\+\s+different scenes/g, '700+ different prompts'],
    // ES
    [/300\+\s+prompts \+18 probados organizados por categoría/g, '700+ prompts +18 probados de foto, video y movimiento, organizados por categoría'],
    [/300\+\s+prompts \+18 listos para copiar y pegar, organizados/g, '700+ prompts +18 de foto, video y movimiento, listos para copiar y pegar, organizados'],
    [/con los 300\+\s+prompts en formato copiar-pegar/g, 'con el pack de 300 prompts en formato copiar-pegar, la biblioteca completa de 700+ prompts dentro de tu cuenta'],
    [/300\+\s+escenas diferentes/g, '700+ prompts diferentes']
  ];

  var active = MODO === 'on' && NUMERO_NO_LINK.test(location.search);
  window.tamlOferta700 = { active: active };
  if (!active) return;

  function to700(text) {
    if (text.indexOf('300+') < 0) return text;
    for (var i = 0; i < FRASES.length; i++) text = text.replace(FRASES[i][0], FRASES[i][1]);
    return text.replace(/300\+/g, '700+');
  }
  function swapText(node) {
    var parent = node.parentNode;
    if (parent && (parent.nodeName === 'SCRIPT' || parent.nodeName === 'STYLE')) return;
    var after = to700(node.nodeValue);
    if (after !== node.nodeValue) node.nodeValue = after;
  }
  function swapImage(image) {
    var src = image.getAttribute('src') || '';
    if (BANNER.de.test(src)) image.setAttribute('src', BANNER.para);
    var alt = image.getAttribute('alt') || '';
    if (to700(alt) !== alt) image.setAttribute('alt', to700(alt));
  }
  function swapIn(node) {
    if (node.nodeType === 3) { swapText(node); return; }
    if (node.nodeType !== 1 || node.nodeName === 'SCRIPT' || node.nodeName === 'STYLE') return;
    if (node.nodeName === 'IMG') { swapImage(node); return; }
    for (var child = node.firstChild; child; child = child.nextSibling) swapIn(child);
  }

  document.title = to700(document.title);
  var observer = new MutationObserver(function (changes) {
    for (var i = 0; i < changes.length; i++) {
      if (changes[i].type === 'characterData') swapText(changes[i].target);
      else for (var j = 0; j < changes[i].addedNodes.length; j++) swapIn(changes[i].addedNodes[j]);
    }
  });
  observer.observe(document.documentElement, { childList: true, characterData: true, subtree: true });
  document.addEventListener('DOMContentLoaded', function () {
    observer.disconnect();
    swapIn(document.body);
  });
})();
