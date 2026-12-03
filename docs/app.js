import {searchWorks} from './lib/openalex.js';
import {parseBibtex} from './lib/bibtex.js';
import {parseRis} from './lib/ris.js';
import {examples} from './lib/ornek.js';
import {source, mergeSources, doiUrl, MAX_INPUT} from './lib/normal.js';
import {parseThemes, ruleMatrix, frequentTerms} from './lib/kural.js';
import {makePrompt, parseClaude} from './lib/claude.js';
import {csv, markdownTable, matrixRows, claimRows, report, ris} from './lib/disa.js';

const $ = id => document.getElementById(id);
const storageKey = 'literatur-matrisi-v1';
let sources = [];
let analysis = null;
let matrix = null;
let generation = 0;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
const selected = () => sources.filter(item => item.selected);
const status = (id, text = '') => { $(id).textContent = text; };
const authors = item => item.authors.slice(0, 3).join(', ') + (item.authors.length > 3 ? ' vd.' : '');

function save() {
  if (!$('remember').checked) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify({sources, themes: $('themes').value, analysis}));
  } catch {
    status('storage-status', 'Çalışma kaydedilemedi. Tarayıcı depolama alanı dolu veya erişime kapalı olabilir.');
  }
}

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!saved || !Array.isArray(saved.sources)) return;
    $('remember').checked = true;
    const ids = new Set();
    sources = saved.sources.slice(0, 60).flatMap(raw => {
      const item = source(raw);
      if (!item || typeof raw.id !== 'string' || !/^K[1-9]\d{0,5}$/.test(raw.id) || ids.has(raw.id)) return [];
      ids.add(raw.id);
      return [{...item, id: raw.id, selected: raw.selected === true}];
    });
    if (typeof saved.themes === 'string') $('themes').value = saved.themes.slice(0, MAX_INPUT);
    if (saved.analysis) {
      const key = claim => JSON.stringify([claim.iddia, claim.kaynak, claim.alinti, claim.tema]);
      const verified = new Set((saved.analysis.iddialar ?? []).filter(claim => claim?.verified === true).map(key));
      analysis = parseClaude(JSON.stringify(saved.analysis), selected());
      for (const claim of analysis.iddialar) claim.verified = verified.has(key(claim));
    }
  } catch {
    status('storage-status', 'Kaydedilmiş çalışmanın bir bölümü okunamadı.');
  }
}

function download(name, mime, text) {
  const url = URL.createObjectURL(new Blob([text], {type: mime + ';charset=utf-8'}));
  const link = element('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function linkDoi(item) {
  const url = doiUrl(item?.doi);
  if (!url) return null;
  const link = element('a', 'DOI');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function citation(item) {
  const node = element('span', [authors(item), item.year].filter(Boolean).join(' · '));
  const link = linkDoi(item);
  if (link) node.append(' · ', link);
  return node;
}

function table(headers, rows, name) {
  const wrap = element('div', undefined, 'table-wrap');
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', name);
  const grid = element('table');
  const head = grid.createTHead().insertRow();
  for (const header of headers) {
    const cell = element('th', header);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = grid.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    row.forEach((value, index) => {
      const cell = element(index === 0 ? 'th' : 'td');
      if (index === 0) cell.scope = 'row';
      if (value instanceof Node) cell.append(value);
      else cell.textContent = value ?? '';
      tr.append(cell);
    });
  }
  wrap.append(grid);
  return wrap;
}

function renderSources() {
  $('source-list').replaceChildren(...sources.map(item => {
    const row = element('li');
    const label = element('label', undefined, 'check');
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.checked = item.selected;
    checkbox.addEventListener('change', () => {
      item.selected = checkbox.checked;
      selectionChanged();
    });
    label.append(checkbox, element('span', `${item.id} · ${item.title}${item.example ? ' · Örnek' : ''}`));
    const meta = element('p', undefined, 'meta');
    const details = [authors(item) || 'Yazar belirtilmedi', item.year ?? 'Yıl belirtilmedi',
      item.language || 'Dil belirtilmedi', item.cited === null ? 'Atıf sayısı belirtilmedi' : `${item.cited} atıf`];
    meta.append(details.join(' · '));
    const link = linkDoi(item);
    if (link) meta.append(' · ', link);
    row.append(label, meta);
    if (item.abstract) {
      const abstract = element('details');
      abstract.append(element('summary', 'Özeti oku'), element('p', item.abstract));
      row.append(abstract);
    }
    return row;
  }));
}

function renderSelection() {
  const active = selected();
  status('source-count', sources.length ? `${sources.length} kaynaktan ${active.length} seçili · En fazla 60 kaynak` :
    'Arama yap, örnek veriyi aç veya kendi kaynaklarını içe aktar.');
  const terms = frequentTerms(active);
  status('term-list', terms.length ? 'Sık terimler: ' + terms.map(([word, count]) => `${word} (${count})`).join(' · ') : '');
  for (const id of ['make-matrix', 'open-claude', 'parse-claude', 'report', 'ris', 'print']) $(id).disabled = !active.length;
  $('all').disabled = !sources.length || active.length === sources.length;
  $('none').disabled = !active.length;
}

function selectionChanged() {
  analysis = null;
  matrix = null;
  $('prompt-copy').hidden = true;
  $('prompt').value = '';
  status('prompt-status');
  status('rule-status');
  status('claude-status');
  renderSelection();
  renderMatrix();
  renderAnalysis();
  save();
}

function add(items, label) {
  if (!items.length) {
    status('source-status', `${label} kullanılabilir kaynak döndürmedi.`);
    return false;
  }
  const previous = sources.length;
  sources = mergeSources(sources, items);
  const added = sources.length - previous;
  renderSources();
  selectionChanged();
  status('source-status', `${label} · ${added} yeni kaynak eklendi.` +
    (items.length > added ? ' Tekrarlar birleştirildi veya 60 kaynak sınırına ulaşıldı.' : ''));
  return true;
}

function renderMatrix() {
  $('rule-matrix').replaceChildren();
  $('matrix-actions').hidden = !matrix;
  if (!matrix) return;
  const {active, themes, cells} = matrix;
  const rows = active.map((item, index) => [`${item.id} · ${item.title}`, ...cells[index].map(cell => {
    if (!cell.count) return '0';
    const content = element('span', String(cell.count));
    content.append(element('span', cell.evidence, 'evidence'));
    return content;
  })]);
  $('rule-matrix').append(table(['Kaynak', ...themes.map(theme => theme.name)], rows, 'Kural modu matrisi'));
}

function list(title, entries) {
  const group = element('div');
  group.append(element('h3', title));
  if (entries.length) {
    const items = element('ul');
    items.append(...entries.map(entry => element('li', entry)));
    group.append(items);
  }
  return group;
}

function verificationCount() {
  const claims = analysis.iddialar;
  status('verified-count', `${claims.length} iddiadan ${claims.filter(item => item.verified).length} doğrulandı.`);
}

function renderAnalysis() {
  const container = $('claude-result');
  container.replaceChildren();
  $('claims-csv').disabled = !analysis?.iddialar.length;
  if (!analysis) return;
  const active = selected();
  const known = new Map(active.map(item => [item.id, item]));
  if (analysis.temalar.length) {
    const heading = element('h3', 'Tema matrisi ');
    heading.append(element('span', 'Claude', 'badge'));
    container.append(heading, table(['Tema', ...active.map(item => item.id)],
      analysis.temalar.map(theme => {
        const label = element('span', theme.ad);
        if (theme.aciklama) label.append(element('span', theme.aciklama, 'evidence'));
        return [label, ...active.map(item => theme.kaynaklar.includes(item.id) ? 'Eşleşiyor' : '—')];
      }), 'Claude tema matrisi'));
  }
  const count = element('p');
  count.id = 'verified-count';
  count.setAttribute('role', 'status');
  container.append(element('h3', 'İddia–kaynak tablosu'), count);
  verificationCount();
  if (analysis.iddialar.length) {
    const rows = analysis.iddialar.map(claim => {
      const item = known.get(claim.kaynak);
      const ref = element('span', item.id);
      ref.append(element('br'), citation(item));
      const label = element('label', undefined, 'check');
      const checkbox = element('input');
      checkbox.type = 'checkbox';
      checkbox.checked = claim.verified;
      checkbox.addEventListener('change', () => {
        claim.verified = checkbox.checked;
        verificationCount();
        save();
      });
      label.append(checkbox, element('span', 'Özeti okuyup doğruladım'));
      return [claim.iddia, ref, claim.alinti, claim.tema, label];
    });
    container.append(table(['İddia', 'Kaynak', 'Alıntı', 'Tema', 'Doğrulama'], rows, 'İddialar ve kaynak alıntıları'));
  }
  container.append(list('Çelişkiler', analysis.celiskiler.map(item =>
    item.aciklama + (item.kaynaklar.length ? ` (${item.kaynaklar.join(', ')})` : ''))),
  list('Boşluklar', analysis.bosluklar));
}

$('search').addEventListener('submit', async event => {
  event.preventDefault();
  const query = $('query').value.trim();
  const from = $('from').value;
  const to = $('to').value;
  if (!query || (from && to && Number(from) > Number(to))) {
    status('source-status', 'Bir arama sözcüğü yaz ve yıl aralığını kontrol et.');
    return;
  }
  const current = generation;
  $('search-button').disabled = true;
  status('source-status', 'Kaynaklar aranıyor…');
  try {
    const result = await searchWorks({query, from, to, count: Number($('count').value),
      language: $('language').value, apiKey: $('key').value.trim()});
    if (current === generation) add(result.sources, result.provider);
  } catch (error) {
    if (current === generation) {
      status('source-status', error.status ?
        `Arama servisi HTTP ${error.status} yanıtı verdi. Bilgileri kontrol edip yeniden dene.` :
        'Arama tamamlanamadı. Bağlantını kontrol et veya örnek veriyi kullan.');
    }
  } finally {
    $('search-button').disabled = false;
  }
});

$('example').onclick = () => add(examples, 'Örnek veri');
$('bibliography').onsubmit = event => {
  event.preventDefault();
  const format = $('format').value;
  const parser = format === 'RIS' ? parseRis : parseBibtex;
  if (add(parser($('records').value), format)) $('records').value = '';
};
$('manual').onsubmit = event => {
  event.preventDefault();
  const item = source({title: $('title').value, abstract: $('abstract').value});
  if (!item?.abstract) return status('source-status', 'Başlık ve özet alanlarını doldur.');
  if (add([item], 'Elle ekleme')) event.target.reset();
};
$('upload').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const current = generation;
  try {
    if (file.size > 4_000_000) throw new Error();
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.sources)) throw new Error();
    if (current === generation) add(data.sources.slice(0, 60).map(source).filter(Boolean), 'JSON dosyası');
  } catch {
    if (current === generation) status('source-status', '4 MB sınırına uyan, kaynaklar içeren bir tarama JSON dosyası seç.');
  }
};
for (const [id, checked] of [['all', true], ['none', false]]) {
  $(id).onclick = () => {
    sources.forEach(item => { item.selected = checked; });
    renderSources();
    selectionChanged();
    (checked ? $('none') : $('all')).focus();
  };
}
$('rules').onsubmit = event => {
  event.preventDefault();
  const themes = parseThemes($('themes').value);
  if (themes.length < 2 || themes.length > 8) return status('rule-status', 'Anahtar kelimeleriyle birlikte 2–8 tema gir.');
  const active = selected();
  matrix = {active, themes, cells: ruleMatrix(active, themes)};
  status('rule-status', `${active.length} kaynak ve ${themes.length} tema karşılaştırıldı.`);
  renderMatrix();
};
$('themes').oninput = () => {
  matrix = null;
  status('rule-status');
  renderMatrix();
  save();
};
function exportMatrix(extension, formatter, type) {
  if (matrix) download('tema-matrisi.' + extension, type, formatter(matrixRows(matrix.active, matrix.themes, matrix.cells)));
}
$('matrix-md').onclick = () => exportMatrix('md', markdownTable, 'text/markdown');
$('matrix-csv').onclick = () => exportMatrix('csv', csv, 'text/csv');
$('open-claude').onclick = async () => {
  const {text, shortened} = makePrompt(selected());
  const notice = shortened ? ' İstem sınırına uymak için en uzun özetler kısaltıldı.' : '';
  $('prompt-copy').hidden = false;
  $('prompt').value = text;
  // Open during the user gesture so popup protection allows the tab.
  const copy = navigator.clipboard?.writeText(text);
  window.open('https://claude.ai/new', '_blank', 'noopener');
  try {
    if (!copy) throw new Error();
    await copy;
    status('prompt-status', 'İstem panoya kopyalandı.' + notice);
  } catch {
    $('prompt').focus();
    $('prompt').select();
    status('prompt-status', 'Panoya erişilemedi. İstemi seçili alandan kopyala.' + notice);
  }
};
function dropSummary(drop) {
  const items = `Atılan öğeler · Tema: ${drop.temalar}, iddia: ${drop.iddialar}, çelişki: ${drop.celiskiler}, boşluk: ${drop.bosluklar}.`;
  const reasons = `Bilinmeyen kaynak başvurusu: ${drop.unknown}. Eşleşmeyen veya kısa alıntı: ${drop.quote}.`;
  const budget = drop.budget ? ` Tarama sınırına takılan alıntı: ${drop.budget}.` : '';
  return `${items} ${reasons}${budget}`;
}

$('claude-form').onsubmit = event => {
  event.preventDefault();
  try {
    analysis = parseClaude($('response').value, selected());
    status('claude-status', dropSummary(analysis.dropped));
    renderAnalysis();
    save();
  } catch (error) {
    status('claude-status', error.message + (error.dropped ? ' ' + dropSummary(error.dropped) : ''));
  }
};

$('report').onclick = () => download('literatur-raporu.md', 'text/markdown', report(analysis, selected()) + (matrix ? '\n## Kural modu matrisi\n\n' +
    markdownTable(matrixRows(matrix.active, matrix.themes, matrix.cells)) + '\n' : ''));
$('claims-csv').onclick = () => download('iddialar.csv', 'text/csv', csv(claimRows(analysis.iddialar, selected())));
$('ris').onclick = () => download('kaynaklar.ris', 'application/x-research-info-systems', ris(selected()));
$('print').onclick = () => {
  const active = selected();
  const output = $('print-content');
  output.replaceChildren(element('h2', 'Literatür Matrisi'));
  if (matrix) {
    const [headers, ...rows] = matrixRows(matrix.active, matrix.themes, matrix.cells);
    output.append(element('h3', 'Kural modu matrisi'), table(headers, rows, 'Kural modu matrisi'));
  }
  if (analysis) {
    output.append(list('Temalar', analysis.temalar.map(item => [item.ad, item.aciklama, item.kaynaklar.join(', ')].filter(Boolean).join(' · '))));
    for (const [verified, title] of [[true, 'Doğrulanmış iddialar'], [false, 'Doğrulanmamış iddialar']]) {
      const [headers, ...rows] = claimRows(analysis.iddialar.filter(item => item.verified === verified), active);
      output.append(element('h3', title), table(headers, rows, title));
    }
    output.append(list('Çelişkiler', analysis.celiskiler.map(item => [item.aciklama, item.kaynaklar.join(', ')].filter(Boolean).join(' · '))),
      list('Boşluklar', analysis.bosluklar));
  }
  output.append(list('Kaynakça', active.map(item => [authors(item), item.year, item.title, item.journal,
    doiUrl(item.doi), item.example ? 'Örnek' : ''].filter(Boolean).join(' · '))));
  window.print();
};
$('remember').onchange = event => {
  status('storage-status');
  if (event.target.checked) save();
  else clearStorage();
};
function clearStorage() {
  try {
    localStorage.removeItem(storageKey);
    return true;
  } catch {
    status('storage-status', 'Tarayıcı depolamasına erişilemedi.');
    return false;
  }
}
$('delete').onclick = () => {
  generation++;
  const removed = clearStorage();
  $('remember').checked = false;
  sources = [];
  for (const id of ['search', 'bibliography', 'manual', 'rules', 'claude-form']) $(id).reset();
  $('upload').value = '';
  $('print-content').replaceChildren();
  status('source-status');
  if (removed) status('storage-status', 'Çalışma ve kayıtlı veriler silindi.');
  renderSources();
  selectionChanged();
};

restore();
renderSources();
renderSelection();
renderMatrix();
renderAnalysis();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
