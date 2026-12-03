import {source} from './normal.js';
import {crossrefSources, crossrefUrl} from './crossref.js';

export function rebuildAbstract(index) {
  if (!index || typeof index !== 'object' || Array.isArray(index)) return '';
  const words = Array(2000);
  for (const [word, positions] of Object.entries(index)) {
    if (!Array.isArray(positions)) continue;
    for (const position of positions) {
      if (Number.isInteger(position) && position >= 0 && position < words.length && words[position] === undefined) {
        words[position] = word.slice(0, 200);
      }
    }
  }
  return words.filter(Boolean).join(' ');
}
export function openAlexUrl({query, count, from, to, language, apiKey}) {
  const url = new URL('https://api.openalex.org/works');
  const filter = ['has_abstract:true'];
  if (from || to) filter.push(`publication_year:${from || 1000}-${to || 9999}`);
  if (language) filter.push('language:' + language);
  url.search = new URLSearchParams({search: query, 'per-page': count, filter: filter.join(','),
    select: 'id,doi,title,publication_year,authorships,abstract_inverted_index,primary_location,language,cited_by_count'});
  if (apiKey) url.searchParams.set('api_key', apiKey);
  return url;
}
export function openAlexSources(data, count) {
  if (!Array.isArray(data?.results)) throw new Error('OpenAlex yanıtı okunamadı.');
  return data.results.slice(0, count).map(item => source({
    title: item?.title, doi: item?.doi, year: item?.publication_year,
    authors: Array.isArray(item?.authorships) ? item.authorships.slice(0, 100).map(entry => entry?.author?.display_name) : [],
    abstract: rebuildAbstract(item?.abstract_inverted_index),
    journal: item?.primary_location?.source?.display_name, language: item?.language, cited: item?.cited_by_count
  })).filter(item => item?.abstract);
}
async function request(url, fetcher) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetcher(url.toString(), {signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer'});
    if (!response.ok) {
      const error = new Error(`Arama servisi HTTP ${response.status} yanıtı verdi.`);
      error.status = response.status;
      throw error;
    }
    const limit = 4_000_000;
    const reader = response.body?.getReader();
    if (!reader) throw new Error('Yanıt akışı okunamadı.');
    const decoder = new TextDecoder();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const {value, done} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > limit) {
          controller.abort();
          throw new Error('Yanıt boyut sınırını aştı.');
        }
        chunks.push(decoder.decode(value, {stream: true}));
      }
    } finally {
      reader.releaseLock();
    }
    chunks.push(decoder.decode());
    return JSON.parse(chunks.join(''));
  } finally {
    clearTimeout(timer);
  }
}
export async function searchWorks(options, fetcher = globalThis.fetch) {
  let data;
  try {
    data = await request(openAlexUrl(options), fetcher);
  } catch (error) {
    if (!(error.status === 429 || error.status >= 500 || error instanceof TypeError || error.name === 'AbortError')) throw error;
    data = await request(crossrefUrl(options), fetcher);
    return {provider: 'Crossref', sources: crossrefSources(data, options.count, options.language)};
  }
  return {provider: 'OpenAlex', sources: openAlexSources(data, options.count)};
}
