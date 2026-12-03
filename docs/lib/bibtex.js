import {MAX_INPUT, source} from './normal.js';

function readValue(text, start) {
  const opening = text[start];
  if (opening !== '{' && opening !== '"') {
    let end = start;
    while (end < text.length && /[\w.:/-]/.test(text[end])) end++;
    return [text.slice(start, end), end];
  }
  let depth = 0;
  for (let end = start + 1; end < text.length; end++) {
    const char = text[end];
    if (char === '\\') {
      end++;
      continue;
    }
    if (char === '{') depth++;
    else if ((char === '}' && opening === '{' || char === '"' && opening === '"') && depth === 0) {
      return [text.slice(start + 1, end).replace(/[{}]/g, '').replace(/\s+/g, ' ').trim(), end + 1];
    } else if (char === '}' && depth > 0) depth--;
  }
  return ['', text.length];
}
export function parseBibtex(input) {
  const text = input.slice(0, MAX_INPUT);
  const records = [];
  let cursor = 0;
  while (cursor < text.length && records.length < 60) {
    const marker = text.indexOf('@', cursor);
    if (marker < 0) break;
    cursor = marker + 1;
    const header = /^[A-Za-z]{1,30}\s{0,80}([({])/.exec(text.slice(cursor, cursor + 112));
    if (!header) continue;
    cursor += header[0].length;
    const closing = header[1] === '{' ? '}' : ')';
    while (cursor < text.length && ![',', closing, '@'].includes(text[cursor])) cursor++;
    if (text[cursor] !== ',') continue;
    cursor++;
    const fields = new Map();
    while (cursor < text.length) {
      while (cursor < text.length && /[\s,]/.test(text[cursor])) cursor++;
      if (text[cursor] === closing) {
        cursor++;
        break;
      }
      if (text[cursor] === '@') break;
      const field = /^[A-Za-z][\w-]{0,39}/.exec(text.slice(cursor, cursor + 40));
      if (!field) {
        cursor++;
        continue;
      }
      cursor += field[0].length;
      while (cursor < text.length && /\s/.test(text[cursor])) cursor++;
      if (text[cursor] !== '=') continue;
      cursor++;
      while (cursor < text.length && /\s/.test(text[cursor])) cursor++;
      const [value, end] = readValue(text, cursor);
      fields.set(field[0].toLowerCase(), value);
      cursor = end;
    }
    const item = source({
      title: fields.get('title'), year: fields.get('year'), doi: fields.get('doi'),
      abstract: fields.get('abstract'), journal: fields.get('journal'), language: fields.get('language'),
      authors: (fields.get('author') ?? '').split(/\s+and\s+/i)
    });
    if (item) records.push(item);
  }
  return records;
}
