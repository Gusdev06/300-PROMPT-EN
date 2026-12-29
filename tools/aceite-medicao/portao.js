/* Aceite da medição de anúncios nas páginas soltas (TKT-140). Fonte única: aplicar.mjs copia este arquivo para dentro
 * de cada página, então não há arquivo a mais para baixar nem para falhar.
 *  - Cada script de medição fica escrito como type="text/plain" data-medicao: o navegador não roda nem baixa.
 *  - Fora do EEE, do Reino Unido e da Suíça, ou com o aceite dado, o portão solta todos na hora, na mesma ordem.
 *  - Onde a lei pede aceite, mostra a pergunta e só solta depois do sim. Recusar apaga o que a medição guardou.
 *  - Mesma lista de fusos e mesmo cookie (taml_measure) de lib/measurement-consent.ts, no site.
 *  - Interruptor: MODO = 'off' solta sempre, como antes.
 */
(function (w, d) {
  'use strict';
  var MODO = 'on';
  var COOKIE = 'taml_measure';
  var MAX_AGE = 60 * 60 * 24 * 180;
  var SEM_LUGAR = /^(UTC|GMT|Etc\/.*)$/;
  var EUROPA_SEM_ACEITE = /^Europe\/(Moscow|Kaliningrad|Samara|Volgograd|Saratov|Ulyanovsk|Astrakhan|Kirov|Simferopol|Minsk|Istanbul|Kiev|Kyiv|Uzhgorod|Zaporozhye|Chisinau|Tiraspol|Sarajevo|Skopje|Podgorica|Tirane)$/;
  var FORA_DA_EUROPA = /^(Atlantic\/(Canary|Madeira|Azores|Reykjavik|Faroe|Faeroe)|Arctic\/Longyearbyen|Africa\/Ceuta|Asia\/(Nicosia|Famagusta)|America\/(Guadeloupe|Martinique|Cayenne|Marigot)|Indian\/(Reunion|Mayotte))$/;
  var CHAVES = /^(utm_(source|medium|campaign|content|term|id)|xcod|sck|src|lead(-[a-z]+)?)(_exp)?$|^utmify_fired_at:/;
  var CHECKOUT = /(^|\.)(centerpag\.com|perfectpay\.com\.br|mycheckoutt\.com|cakto\.com\.br)$/;
  var AFILIADA = /^aff_[\w-]{1,60}$/i;

  var TEXTO = {
    pt: ['Podemos medir esta visita?', 'Se você aceitar, a UTMify, a Meta e o Google recebem dados da sua visita, como IP, páginas vistas e o e-mail, o telefone e o nome que você digitar, para sabermos qual anúncio trouxe você. Recusar não muda nada na sua compra.', 'Aceitar', 'Recusar', 'Privacidade', 'Medição de anúncios'],
    es: ['¿Podemos medir esta visita?', 'Si aceptas, UTMify, Meta y Google reciben datos de tu visita, como la IP, las páginas vistas y el correo, el teléfono y el nombre que escribas, para saber qué anuncio te trajo. Rechazar no cambia nada en tu compra.', 'Aceptar', 'Rechazar', 'Privacidad', 'Medición de anuncios'],
    en: ['Can we measure this visit?', 'If you accept, UTMify, Meta and Google receive data about your visit, such as your IP address, the pages you view and the email, phone number and name you type, so we know which ad brought you here. Declining changes nothing in your purchase.', 'Accept', 'Decline', 'Privacy', 'Ad measurement'],
    it: ['Possiamo misurare questa visita?', "Se accetti, UTMify, Meta e Google ricevono dati sulla tua visita, come l'indirizzo IP, le pagine visualizzate e l'email, il telefono e il nome che scrivi, per sapere quale annuncio ti ha portato qui. Rifiutare non cambia nulla nel tuo acquisto.", 'Accetta', 'Rifiuta', 'Privacy', 'Misurazione degli annunci'],
    fr: ['Pouvons-nous mesurer cette visite ?', "Si vous acceptez, UTMify, Meta et Google reçoivent des données sur votre visite, comme l'adresse IP, les pages vues et l'e-mail, le téléphone et le nom que vous saisissez, pour savoir quelle publicité vous a amené ici. Refuser ne change rien à votre achat.", 'Accepter', 'Refuser', 'Confidentialité', 'Mesure publicitaire'],
    de: ['Dürfen wir diesen Besuch messen?', 'Wenn Sie zustimmen, erhalten UTMify, Meta und Google Daten zu Ihrem Besuch, etwa IP-Adresse, aufgerufene Seiten sowie E-Mail, Telefonnummer und Name, die Sie eingeben. So wissen wir, welche Anzeige Sie hergeführt hat. Ablehnen ändert nichts an Ihrem Kauf.', 'Zustimmen', 'Ablehnen', 'Datenschutz', 'Anzeigenmessung']
  };

  function precisaDeAceite() {
    var fuso;
    try { fuso = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { fuso = ''; }
    if (!fuso || SEM_LUGAR.test(fuso)) return true;
    if (fuso.indexOf('Europe/') === 0) return !EUROPA_SEM_ACEITE.test(fuso);
    return FORA_DA_EUROPA.test(fuso);
  }
  var escolhaDaCarga = '';
  function escolha() {
    var m = new RegExp('(?:^|; )' + COOKIE + '=([01])(?:;|$)').exec(d.cookie || '');
    return m ? m[1] : escolhaDaCarga; // o cookie vem primeiro: a escolha pode ter mudado em outra aba
  }
  var pergunta = precisaDeAceite();
  function pode() {
    if (MODO === 'off') return true;
    return escolha() === '1' || (escolha() === '' && !pergunta);
  }

  // `onclick="fbq && fbq(...)"` das páginas quebra se o nome não existir; como propriedade vazia, só não faz nada.
  if (!('fbq' in w)) w.fbq = undefined;
  if (!('gtag' in w)) w.gtag = undefined;

  var solto = false;
  function soltar() {
    solto = true;
    var presos = d.querySelectorAll('script[data-medicao]');
    for (var i = 0; i < presos.length; i++) {
      var preso = presos[i];
      var novo = d.createElement('script');
      for (var j = 0; j < preso.attributes.length; j++) {
        var atributo = preso.attributes[j];
        if (atributo.name !== 'type' && atributo.name !== 'data-medicao') novo.setAttribute(atributo.name, atributo.value);
      }
      novo.text = preso.text;
      preso.parentNode.replaceChild(novo, preso);
    }
  }

  function apagar() {
    var partes = String(location.hostname || '').split('.');
    var cookies = (d.cookie || '').split('; ');
    for (var i = 0; i < cookies.length; i++) {
      var nome = cookies[i].split('=')[0];
      if (!/^(_fbp|_fbc|_ga|_ga_\w+|_gid|theaimodelab_attribution)$/.test(nome)) continue;
      d.cookie = nome + '=; Max-Age=0; Path=/';
      for (var j = 0; j < partes.length - 1; j++) d.cookie = nome + '=; Max-Age=0; Path=/; Domain=' + partes.slice(j).join('.');
    }
    try {
      var chaves = Object.keys(localStorage);
      for (var k = 0; k < chaves.length; k++) if (CHAVES.test(chaves[k])) localStorage.removeItem(chaves[k]);
    } catch (e) { /* localStorage bloqueado */ }
  }

  // Sem a UTMify ninguém leva o src ao checkout. O código da afiliada é o que paga a comissão dela, não medição: segue
  // do endereço para o link, sem guardar nada. As utm_ e os identificadores de clique não seguem.
  function levarAfiliada() {
    var src = new URLSearchParams(location.search).get('src') || '';
    if (!AFILIADA.test(src)) return;
    var links = d.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      try {
        var url = new URL(links[i].href);
        if (!CHECKOUT.test(url.hostname) || url.searchParams.get('src')) continue;
        url.searchParams.set('src', src);
        links[i].href = url.toString();
      } catch (e) { /* link sem endereço */ }
    }
  }

  function textos() { return TEXTO[String(d.documentElement.lang || 'en').slice(0, 2).toLowerCase()] || TEXTO.en; }
  function enderecoDaPolitica() {
    var link = d.querySelector('a[href*="privacidade"],a[href*="/legal/privacy"]');
    return link ? link.href : 'https://www.theaimodelab.com/politica-de-privacidade';
  }

  var caixa = null;
  function fechar() { if (caixa) { caixa.parentNode.removeChild(caixa); caixa = null; } }
  function escolher(valor) {
    escolhaDaCarga = valor;
    d.cookie = COOKIE + '=' + valor + '; Max-Age=' + MAX_AGE + '; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
    fechar();
    if (valor === '1') { if (!solto) soltar(); return; }
    apagar();
    // script já carregado não se descarrega: só uma carga nova para de mandar
    if (solto) location.reload();
  }
  function perguntar() {
    if (caixa) return;
    var t = textos();
    var botao = 'flex:1;min-height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.28);background:#26262b;color:#fff;font:600 14px/1 system-ui,sans-serif;cursor:pointer';
    caixa = d.createElement('section');
    caixa.setAttribute('role', 'region');
    caixa.setAttribute('aria-label', t[0]);
    caixa.setAttribute('data-aceite-medicao', '');
    caixa.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483600;max-width:576px;margin:0 auto;padding:12px;box-sizing:border-box';
    caixa.innerHTML = '<div style="background:#141416;border:1px solid rgba(255,255,255,.16);border-radius:16px;padding:16px;color:#fff;text-align:left;box-shadow:0 24px 80px rgba(0,0,0,.6)">'
      + '<p style="margin:0;font:600 14px/1.4 system-ui,sans-serif;color:#fff"></p>'
      + '<p style="margin:6px 0 0;font:400 12px/1.55 system-ui,sans-serif;color:rgba(255,255,255,.74)"><span></span> <a target="_blank" rel="noopener" style="color:#fff;text-decoration:underline"></a></p>'
      + '<div style="display:flex;gap:8px;margin-top:12px"><button type="button" style="' + botao + '"></button><button type="button" style="' + botao + '"></button></div></div>';
    caixa.querySelector('p').textContent = t[0];
    caixa.querySelector('span').textContent = t[1];
    var link = caixa.querySelector('a');
    link.textContent = t[4];
    link.href = enderecoDaPolitica();
    var botoes = caixa.querySelectorAll('button');
    botoes[0].textContent = t[3];
    botoes[1].textContent = t[2];
    botoes[0].addEventListener('click', function () { escolher('0'); });
    botoes[1].addEventListener('click', function () { escolher('1'); });
    d.body.appendChild(caixa);
  }

  // Mudar de ideia tem de ser tão fácil quanto escolher: link no rodapé, em qualquer país.
  function linkDoRodape() {
    var rodape = d.querySelector('[data-legal-footer],.pg-legal,footer') || d.body;
    var link = d.createElement('a');
    link.href = '#';
    link.setAttribute('data-aceite-medicao-link', '');
    link.textContent = textos()[5];
    link.style.cssText = 'display:inline-block;margin:8px;padding:8px;font:12px/1.6 system-ui,sans-serif;color:#9a9a9a;text-decoration:underline';
    link.addEventListener('click', function (evento) { evento.preventDefault(); perguntar(); });
    rodape.appendChild(link);
  }

  function aoAbrir() {
    if (MODO === 'off') return;
    linkDoRodape();
    if (pode()) return;
    levarAfiliada();
    if (escolha() === '') perguntar();
  }

  w.tamlMedicao = { pode: pode, perguntar: perguntar };
  if (pode()) soltar(); else apagar();
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', aoAbrir); else aoAbrir();
})(window, document);
