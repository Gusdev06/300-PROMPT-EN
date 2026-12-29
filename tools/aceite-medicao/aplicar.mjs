// Põe o portão do aceite nas páginas soltas (TKT-140). Pode rodar quantas vezes quiser: o resultado é o mesmo.
//   node scripts/aceite-medicao/aplicar.mjs <página.html> [...]            grava
//   node scripts/aceite-medicao/aplicar.mjs --conferir <página.html> [...] só confere (sai com 1 se faltar)
// Prende todo script de medição como type="text/plain" data-medicao, tira a imagem do Pixel sem JavaScript (que não
// tem como esperar o aceite) e cola portao.js logo depois do último script preso.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const START = '<!-- aceite-medicao:inicio (gerado por aplicar.mjs, não editar aqui) -->';
const END = '<!-- aceite-medicao:fim -->';
const gateSource = readFileSync(fileURLToPath(new URL('./portao.js', import.meta.url)), 'utf8').replace(/\r\n/g, '\n').trim();
const GATE_BLOCK = `${START}\n<script>\n${gateSource}\n</script>\n${END}`;
const ESCAPED = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const GATE_PATTERN = new RegExp(`\\n?${ESCAPED(START)}[\\s\\S]*?${ESCAPED(END)}`, 'g');
const SCRIPT_PATTERN = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const PIXEL_IMAGE = /[ \t]*<noscript>\s*<img[^>]*facebook\.com\/tr\?[^>]*>\s*<\/noscript>[ \t]*\n?/gi;

/** É o script que CARREGA um medidor (Pixel, UTMify, Google Analytics)? Quem só chama fbq() fica como está. */
export function loadsMeasurement(attributes, body) {
  return /cdn\.utmify\.com\.br|googletagmanager\.com\/gtag/.test(attributes)
    || /fbevents\.js|cdn\.utmify\.com\.br|gtag\(\s*['"]config['"]/.test(body)
    || (/\batob\(/.test(body) && /createElement\(\s*["']script["']\s*\)/.test(body));
}

export function applyGate(html) {
  const newline = html.includes('\r\n') ? '\r\n' : '\n';
  const clean = html.replace(/\r\n/g, '\n').replace(GATE_PATTERN, '').replace(PIXEL_IMAGE, '');
  let lastHeldEnd = -1;
  let result = '';
  let cursor = 0;
  for (const match of clean.matchAll(SCRIPT_PATTERN)) {
    const [whole, attributes, body] = match;
    if (!loadsMeasurement(attributes, body)) continue;
    const held = /\bdata-medicao\b/.test(attributes)
      ? whole
      : whole.replace(/^<script\b/i, '<script type="text/plain" data-medicao');
    result += clean.slice(cursor, match.index) + held;
    cursor = match.index + whole.length;
    lastHeldEnd = result.length;
  }
  result += clean.slice(cursor);
  if (lastHeldEnd < 0) return html;
  return `${result.slice(0, lastHeldEnd)}\n${GATE_BLOCK}${result.slice(lastHeldEnd)}`.replace(/\n/g, newline);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const checkOnly = process.argv.includes('--conferir');
  const pages = process.argv.slice(2).filter((argument) => !argument.startsWith('--'));
  let missing = 0;
  for (const page of pages) {
    const before = readFileSync(page, 'utf8');
    const after = applyGate(before);
    if (after === before) continue;
    missing += 1;
    if (!checkOnly) writeFileSync(page, after);
    process.stdout.write(`${checkOnly ? 'FALTA' : 'gravada'}: ${page}\n`);
  }
  process.stdout.write(`${pages.length} página(s), ${missing} ${checkOnly ? 'sem o portão em dia' : 'gravada(s)'}\n`);
  if (checkOnly && missing) process.exitCode = 1;
}
