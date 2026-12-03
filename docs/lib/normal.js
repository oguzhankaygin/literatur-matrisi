export const MAX_INPUT = 100_000;
export const lower = value => value.toLocaleLowerCase('tr');
export const clean = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
export function doi(value) {
  const text = clean(value, 2048).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
  return /^10\.\d{4,9}\/[!-~]+$/.test(text) ? text : '';
}
export const doiUrl = value => doi(value) && 'https://doi.org/' + doi(value).split('/').map(encodeURIComponent).join('/');
export const year = value => ((typeof value === 'string' || typeof value === 'number') && /^[1-9]\d{3}$/.test(String(value)) ? Number(value) : null);
export function source(value) {
  if (!value || typeof value !== 'object') return null;
  const title = clean(value.title, 500);
  if (!title) return null;
  return {
    title, doi: doi(value.doi), year: year(value.year),
    authors: Array.isArray(value.authors) ? value.authors.slice(0, 100).map(name => clean(name, 200)).filter(Boolean) : [],
    abstract: clean(value.abstract, 24_000), journal: clean(value.journal, 300),
    language: clean(value.language, 12), cited: Number.isSafeInteger(value.cited) && value.cited >= 0 ? value.cited : null,
    example: value.example === true
  };
}
export function mergeSources(existing, incoming) {
  const result = [...existing];
  let next = Math.max(0, ...existing.map(item => Number(item.id.slice(1)))) + 1;
  const titleKey = item => lower(item.title.normalize('NFC')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  for (const raw of incoming.slice(0, 200)) {
    const item = source(raw);
    if (!item) continue;
    const key = titleKey(item);
    const index = result.findIndex(other =>
      (item.doi && item.doi.toLowerCase() === other.doi.toLowerCase()) || (key && key === titleKey(other)));
    if (index < 0) {
      if (result.length < 60) result.push({...item, id: `K${next++}`, selected: true});
      continue;
    }
    const other = result[index];
    result[index] = {...other, doi: other.doi || item.doi, year: other.year ?? item.year,
      authors: other.authors.length ? other.authors : item.authors,
      abstract: other.abstract || item.abstract, journal: other.journal || item.journal,
      language: other.language || item.language, cited: other.cited ?? item.cited};
  }
  return result;
}
