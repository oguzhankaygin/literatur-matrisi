import {lower, MAX_INPUT} from './normal.js';

const words = text => lower(text.normalize('NFC')).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const stop = new Set(('acaba ama ancak artık aslında ayrıca az bazı belki ben beri bile bir birçok biri birkaç biz bu buna ' +
  'bunda bundan bunlar böyle çok çünkü da daha de defa değil diye dolayı en eğer fakat gibi göre hangi hatta hem hep her ' +
  'hiç için ile ise kadar kendi kez ki kim mı mi mu mü nasıl ne neden nerede o olan olarak oldu olur onlar onun öyle pek ' +
  'rağmen sadece sen siz şu taraf tüm üzere var ve veya ya yani yerine yine yok zaman the a an and are as at be been but by ' +
  'can could did do does for from had has have he her his how i if in into is it its may more most no not of on one or our ' +
  'out over she so some such than that their them then there these they this those through to too under up use was were ' +
  'what when where which who will with would you your').split(/\s+/));
export function parseThemes(input) {
  const themes = [];
  for (const line of input.slice(0, MAX_INPUT).split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon < 1) continue;
    const name = line.slice(0, colon).trim().slice(0, 100);
    const keywords = line.slice(colon + 1).slice(0, 2000).split(',').map(words)
      .filter(tokens => tokens.length && tokens.length <= 6 && tokens.every(token => token.length <= 60));
    const unique = [...new Map(keywords.map(tokens => [tokens.join(' '), tokens])).values()].slice(0, 30);
    if (name && unique.length) themes.push({name, keywords: unique});
    if (themes.length > 8) break;
  }
  return themes;
}
export function ruleMatrix(sources, themes) {
  return sources.map(item => {
    const sentences = (item.abstract.match(/[^.!?…]+[.!?…]*[”’"]*|[.!?…]+/g) ?? []).map(text =>
      ({text: text.trim(), tokens: words(text)}));
    return themes.map(theme => {
      let count = 0;
      let evidence = '';
      for (const {text, tokens} of sentences) {
        for (let index = 0; index < tokens.length; index++) {
          if (!theme.keywords.some(keyword => keyword.every((prefix, offset) => prefix.length < 3 ? tokens[index + offset] === prefix : tokens[index + offset]?.startsWith(prefix)))) continue;
          count++;
          evidence ||= text;
        }
      }
      return {count, evidence};
    });
  });
}
export function frequentTerms(sources) {
  const counts = new Map();
  for (const {abstract} of sources) {
    for (const word of words(abstract)) {
      if (word.length < 3 || word.length > 60 || !/^\p{L}[\p{L}\p{M}]*$/u.test(word) || stop.has(word)) continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  return [...counts].sort(([a, first], [b, second]) => second - first || a.localeCompare(b, 'tr')).slice(0, 20);
}
