import {doiUrl} from './normal.js';

export function csv(rows) {
  return rows.map(row => row.map(value => {
    let text = String(value ?? '');
    if (/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
}
export const md = value => String(value ?? '').replace(/[\\|`*_\[\]<>]/g, '\\$&').replace(/\r?\n/g, ' ');
export const markdownTable = rows => [rows[0], rows[0].map(() => '---'), ...rows.slice(1)]
  .map(row => '| ' + row.map(md).join(' | ') + ' |').join('\n');
export function matrixRows(sources, themes, matrix) {
  return [['Kaynak', ...themes.map(theme => theme.name)], ...sources.map((item, index) =>
    [`${item.id} · ${item.title}`, ...matrix[index].map(cell => cell.count ? `${cell.count} · ${cell.evidence}` : '0')])];
}
const singleLine = value => value.replace(/\s+/g, ' ').trim();
export function ris(sources) {
  return sources.map(item => [
    'TY  - JOUR', 'TI  - ' + singleLine(item.title),
    ...item.authors.map(author => 'AU  - ' + singleLine(author)),
    item.year && 'PY  - ' + item.year, item.doi && 'DO  - ' + item.doi,
    item.journal && 'JO  - ' + singleLine(item.journal),
    item.language && 'LA  - ' + singleLine(item.language),
    item.abstract && 'AB  - ' + singleLine(item.abstract), 'ER  -'
  ].filter(Boolean).join('\r\n')).join('\r\n\r\n') + (sources.length ? '\r\n' : '');
}
function apaName(name) {
  const [surname, given] = name.includes(',') ? name.split(',', 2).map(part => part.trim()) :
    [name.trim().split(/\s+/).at(-1), name.trim().split(/\s+/).slice(0, -1).join(' ')];
  const initials = (given.match(/\p{L}[\p{L}\p{M}]*/gu) ?? []).map(word => word[0].toLocaleUpperCase('tr') + '.');
  return initials.length ? `${surname}, ${initials.join(' ')}` : surname;
}
export function apa(item) {
  const names = item.authors.map(apaName);
  const authors = names.length > 20 ? names.slice(0, 19).join(', ') + ', … ' + names.at(-1) :
    names.length > 1 ? names.slice(0, -1).join(', ') + ', & ' + names.at(-1) : names[0] || '';
  return [authors && (authors.endsWith('.') ? md(authors) : md(authors) + '.'), `(${item.year ?? 't.y.'}).`,
    md(item.title) + (/[.?!]$/.test(item.title) ? '' : '.'), item.journal && `*${md(item.journal)}*.`,
    item.doi && doiUrl(item.doi)].filter(Boolean).join(' ');
}
export function claimRows(claims, sources) {
  const known = new Map(sources.map(item => [item.id, item]));
  return [['İddia', 'Kaynak', 'Yazar', 'Yıl', 'DOI', 'Alıntı', 'Tema', 'Doğrulandı'],
    ...claims.map(claim => {
      const item = known.get(claim.kaynak);
      return [claim.iddia, claim.kaynak, item?.authors.join(', '), item?.year, item && doiUrl(item.doi),
        claim.alinti, claim.tema, claim.verified ? 'Evet' : 'Hayır'];
    })];
}
export function report(result, sources) {
  const claims = result?.iddialar ?? [];
  return ['# Literatür Matrisi', '## Temalar',
    ...(result?.temalar ?? []).map(item => `- **${md(item.ad)}** ${md(item.aciklama)} ${md(item.kaynaklar.join(', '))}`.trim()),
    '## Doğrulanmış iddialar', markdownTable(claimRows(claims.filter(item => item.verified), sources)),
    '## Doğrulanmamış iddialar', markdownTable(claimRows(claims.filter(item => !item.verified), sources)),
    '## Çelişkiler', ...(result?.celiskiler ?? []).map(item => `- ${md(item.aciklama)} (${md(item.kaynaklar.join(', '))})`),
    '## Boşluklar', ...(result?.bosluklar ?? []).map(item => '- ' + md(item)),
    '## Kaynakça', ...sources.map(item => `- ${apa(item)}${item.example ? ' (Örnek)' : ''}`)].join('\n\n') + '\n';
}
