import {source} from './normal.js';

const entities = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' '};
export function stripJats(value) {
  if (typeof value !== 'string') return '';
  const input = value.slice(0, 100_000);
  const parts = [];
  let start = 0;
  let tag = -1;
  let quote = '';
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (tag < 0) {
      if (char === '<' && /[A-Za-z/!?]/.test(input[index + 1] ?? '')) tag = index;
    } else if (quote) {
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '>') {
      parts.push(input.slice(start, tag));
      if (/^<\/?(?:jats:)?(?:p|title|sec|br|abstract)(?=[\s/>])/i.test(input.slice(tag, tag + 24))) parts.push(' ');
      start = index + 1;
      tag = -1;
    }
  }
  parts.push(input.slice(start));
  return parts.join('').replace(/&(#x[\da-fA-F]{1,6}|#\d{1,7}|[a-z]{2,8});/g, (match, body) => {
    if (body[0] !== '#') return Object.hasOwn(entities, body) ? entities[body] : match;
    const code = body[1] === 'x' ? parseInt(body.slice(2), 16) : Number(body.slice(1));
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : match;
  }).replace(/\s+/g, ' ').trim();
}
export function crossrefUrl({query, count, from, to}) {
  const url = new URL('https://api.crossref.org/works');
  const filter = ['has-abstract:true'];
  if (from) filter.push('from-pub-date:' + from);
  if (to) filter.push('until-pub-date:' + to);
  url.search = new URLSearchParams({query, rows: count, filter: filter.join(','),
    select: 'DOI,title,author,issued,abstract,container-title,language'});
  return url;
}
export function crossrefSources(data, count, language) {
  const items = data?.message?.items;
  if (!Array.isArray(items)) throw new Error('Crossref yanıtı okunamadı.');
  return items.slice(0, count).map(item => source({
    title: Array.isArray(item?.title) ? item.title[0] : '', doi: item?.DOI,
    year: item?.issued?.['date-parts']?.[0]?.[0], abstract: stripJats(item?.abstract),
    journal: Array.isArray(item?.['container-title']) ? item['container-title'][0] : '',
    language: item?.language,
    authors: Array.isArray(item?.author) ? item.author.slice(0, 100).map(person =>
      [person?.given, person?.family].filter(part => typeof part === 'string').join(' ') || person?.name) : []
  })).filter(item => item?.abstract && (!language || item.language.toLowerCase().split('-')[0] === language));
}
