import {MAX_INPUT, source} from './normal.js';

export function parseRis(input) {
  const records = [];
  let fields = new Map();
  let active;
  function finish() {
    const get = (...tags) => tags.map(tag => fields.get(tag)?.[0]?.join(' ')).find(Boolean);
    const item = source({
      title: get('TI', 'T1'), abstract: get('AB', 'N2'), doi: get('DO'),
      journal: get('JO', 'JF', 'T2'), language: get('LA'), year: get('PY', 'Y1')?.match(/^\d{4}/)?.[0],
      authors: (fields.get('AU') ?? fields.get('A1') ?? []).map(parts => parts.join(' '))
    });
    if (item) records.push(item);
    fields = new Map();
    active = undefined;
  }
  for (const line of input.slice(0, MAX_INPUT).split(/\r?\n/)) {
    const match = /^([A-Z0-9]{2}) {1,2}-(?=[ \t]|$)/.exec(line);
    if (!match) {
      if (active) active.push(line.trim());
      continue;
    }
    const [, tag] = match;
    if (tag === 'TY' || tag === 'ER') {
      finish();
      if (records.length >= 60) return records;
    } else {
      active = [line.slice(match[0].length).trim()];
      if (!fields.has(tag)) fields.set(tag, []);
      fields.get(tag).push(active);
    }
  }
  finish();
  return records;
}
