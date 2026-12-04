// Escada de 2 preços (/en/kit/): o Complete AI Model Kit (US$ 47,90) já inclui voz, vídeo, guia de consistência e
// "Instagram vivo", e o pós-compra da Perfect Pay é o mesmo do Pack (upsell por produto). Sem isto, quem comprou o Kit
// veria upsell do que já tem.
//   data-modo="kit"    (página /en/kit/): clique no Kit marca o cookie pg_kit por 2 h; clique no Pack apaga.
//   data-modo="upsell" (upsells do pós-compra): com o cookie, consome e vai direto ao thank-you (mesma query string).
(function () {
  var NOME = 'pg_kit';
  var script = document.currentScript;
  var modo = (script && script.getAttribute('data-modo')) || '';

  function dominio() {
    return /(^|\.)promptsgoat\.com$/.test(location.hostname) ? '; domain=.promptsgoat.com' : '';
  }
  function gravar(valor, segundos) {
    document.cookie = NOME + '=' + valor + '; path=/; max-age=' + segundos + '; SameSite=Lax' +
      (location.protocol === 'https:' ? '; Secure' : '') + dominio();
  }
  function comprouKit() {
    return document.cookie.split(';').some(function (parte) { return parte.trim() === NOME + '=1'; });
  }

  window.pgKit = {
    marcar: function () { gravar('1', 7200); },
    limpar: function () { gravar('', 0); },
    comprouKit: comprouKit,
  };

  if (modo === 'upsell' && comprouKit()) {
    window.pgKit.limpar();
    location.replace('/en/thank-you.html' + location.search);
    return;
  }

  if (modo === 'kit') {
    document.addEventListener('click', function (evento) {
      var alvo = evento.target;
      var link = alvo && alvo.closest ? alvo.closest('a[data-ckt]') : null;
      if (!link) return;
      if (link.getAttribute('data-ckt') === 'kit') window.pgKit.marcar();
      else window.pgKit.limpar();
    }, true);
  }
})();
