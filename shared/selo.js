/*
 * Analytics (03/12/2026): fora dos domínios próprios, avisa assets.theaimodelab.com/b/px.gif.
 * Não bloqueia, não redireciona, não muda nada na tela.
 */
(function () {
  try {
    var host = (location.hostname || '').toLowerCase();
    if (/(^|\.)(theaimodelab\.com|promptsgoat\.com|funvmake\.com)$/.test(host) || host === 'localhost' || host === '127.0.0.1') return;
    var url = 'https://assets.theaimodelab.com/b/px.gif?s=js&h=' + encodeURIComponent(host) + '&p=' + encodeURIComponent(location.pathname.slice(0, 120));
    var img = new Image(1, 1);
    img.referrerPolicy = 'unsafe-url';
    img.src = url;
  } catch (e) { /* nunca quebra a página */ }
})();
