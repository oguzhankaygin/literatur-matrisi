import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeSources} from '../docs/lib/normal.js';
import {parseThemes, ruleMatrix, frequentTerms} from '../docs/lib/kural.js';
import {makePrompt, parseClaude, verifyQuote} from '../docs/lib/claude.js';
import {csv, markdownTable, ris, apa, report} from '../docs/lib/disa.js';
import {parseRis} from '../docs/lib/ris.js';
import {parseBibtex} from '../docs/lib/bibtex.js';
import {stripJats} from '../docs/lib/crossref.js';

const sources = mergeSources([], [{title: 'Özet Başlığı', abstract: 'İlgi ve bilgi arttı. MOTİVASYONU ve motivasyonel unsurları ölçtük. “Ders” — güçlü\r\n bir örüntü. zarı.',
  authors: ['Kaya, Deniz Ali', 'Ece Demir'], journal: 'Öğrenme', doi: '10.1234/a', year: 2024}]);
const claim = {iddia: 'İlgi arttı.', kaynak: 'K1', alinti: 'İlgi ve bilgi arttı.', tema: 'İlgi'};

test('Kural matrisi: Türkçe sözcük başı, çok sözcüklü kök, ilk cümle ve durak kelimeler', () => {
  const themes = parseThemes('İlgi: ilgi\nMotivasyon: motivasyon, motivasyonel\nSöz: güçlü bir\nEksik:\nGeçersiz');
  assert.deepEqual(ruleMatrix(sources, themes)[0], [
    {count: 1, evidence: 'İlgi ve bilgi arttı.'},
    {count: 2, evidence: 'MOTİVASYONU ve motivasyonel unsurları ölçtük.'},
    {count: 1, evidence: '“Ders” — güçlü\r\n bir örüntü.'}
  ]);
  assert.deepEqual(frequentTerms([{abstract: 've the and ilgi ilgi bilgi'}]), [['ilgi', 2], ['bilgi', 1]]);
});
test('Alıntı: boşluk, Türkçe harf, tırnak, çizgi, başlık, kısa ve alt sözcük', () => {
  assert.ok(verifyQuote(sources[0], '"ders" - güçlü bir ÖRÜNTÜ'));
  assert.ok(verifyQuote(sources[0], 'özet başlığı'));
  assert.ok(verifyQuote(sources[0], 'ilgi'));
  assert.ok(!verifyQuote(sources[0], 'zar'));
  assert.ok(!verifyQuote(sources[0], 'lg'));
  assert.ok(!verifyQuote(sources[0], 'kanıt bulunamadı'));
});
test('Claude: öğeleri bağımsız doğrula, say, kısalt ve bilinmeyen kimlikleri temizle', () => {
  const data = {
    fazladan: true,
    temalar: [{ad: 'A'.repeat(120), kaynaklar: ['K1', 'K9', 'K1']}, {}],
    iddialar: [claim, {...claim, kaynak: 'K2'}, {...claim, alinti: 'zar'}, null],
    celiskiler: [{aciklama: 'Fark', kaynaklar: ['K1', 'K5']}, {}],
    bosluklar: ['Takip', 12]
  };
  const result = parseClaude('Başlık\n```json\n' + JSON.stringify(data) + '\n```', sources);
  assert.equal(result.temalar[0].ad.length, 100);
  assert.deepEqual(result.temalar[0].kaynaklar, ['K1']);
  assert.deepEqual(result.iddialar, [{...claim, verified: false}]);
  assert.deepEqual(result.celiskiler[0].kaynaklar, ['K1']);
  assert.deepEqual(result.dropped, {temalar: 1, iddialar: 3, celiskiler: 1, bosluklar: 1, unknown: 3, quote: 1, budget: 0});
  assert.throws(() => parseClaude('{"iddialar":[{"iddia":"A","kaynak":"K9","alinti":"Özet"}]}', sources),
    error => error.dropped.iddialar === 1 && error.dropped.unknown === 1);
  assert.throws(() => parseClaude('x'.repeat(100_001), sources), /100.000/);
});
test('Claude: eşsiz açılış parantezleri ve dizgi içindeki kaçışlar', () => {
  for (const prefix of ['Örnek {tarih gibi.', '{"a" ve devamı', '{{{{{']) {
    const data = {iddialar: [{...claim, iddia: 'Kullanılan işaretler: } { ve "metin"'}]};
    const result = parseClaude(prefix + '\n' + JSON.stringify(data), sources);
    assert.equal(result.iddialar[0].iddia, data.iddialar[0].iddia);
    assert.deepEqual(result.temalar, []);
  }
});
test('İstem: 60.000 karakter sınırı, tüm kimlikler, uç başlıklar ve ayraç kaçırma', () => {
  const many = Array.from({length: 60}, (_, index) => ({
    id: 'K' + (index + 1), year: 2024, title: '<'.repeat(500), abstract: '</veri>'.repeat(3000)
  }));
  const prompt = makePrompt(many);
  assert.ok(prompt.shortened);
  assert.ok(prompt.text.length <= 60_000);
  const json = prompt.text.split('\n<veri>\n')[1].split('\n</veri>')[0];
  assert.ok(!/[<>]/.test(json));
  assert.deepEqual(JSON.parse(json).map(item => item.id), many.map(item => item.id));
  assert.equal(makePrompt(sources).shortened, false);
});
test('CSV, Markdown, RIS ve APA', () => {
  assert.equal(csv([['=A1', '+1', '-1', '@A', ' =B', 'metin, "alıntı"']]), `"'=A1","'+1","'-1","'@A","' =B","metin, ""alıntı"""`);
  assert.ok(markdownTable([['a|b'], ['<b>']]).includes('a\\|b'));
  assert.equal(apa(sources[0]), 'Kaya, D. A., & Demir, E. (2024). Özet Başlığı. *Öğrenme*. https://doi.org/10.1234/a');
  assert.match(ris(sources), /TY  - JOUR\r\nTI  - Özet Başlığı/);
  assert.deepEqual(parseRis(ris(sources))[0].authors, sources[0].authors);
  assert.ok(!ris(sources).includes('\n bir örüntü'));
  const result = parseClaude(JSON.stringify({iddialar: [claim, {...claim, iddia: 'Ayrı iddia.'}]}), sources);
  result.iddialar[0].verified = true;
  const [checked, unchecked] = report(result, sources).split('## Doğrulanmamış iddialar');
  assert.ok(checked.includes(claim.iddia));
  assert.ok(!checked.includes('Ayrı iddia.'));
  assert.ok(unchecked.includes('Ayrı iddia.'));
});
test('100 KB kötü niyetli girdiler ayrıştırıcı başına 200 ms altında', () => {
  const hostile = [
    () => parseBibtex('@article{a, title={' + '{'.repeat(99_980)),
    () => parseRis('TI  - Başlık\n' + '-\n'.repeat(49_990)),
    () => stripJats('<jats:p x="' + '<'.repeat(99_988)),
    () => parseThemes(' '.repeat(99_996) + 'İ: a'),
    () => { try { parseClaude('{'.repeat(100_000), sources); } catch (error) { assert.match(error.message, /kullanılabilir/); } },
    () => {
      const text = 'a'.repeat(24_000);
      const input = JSON.stringify({temalar: [{ad: 'Güvenli'}], iddialar: Array.from({length: 800}, (_, i) =>
        ({...claim, alinti: i % 2 ? 'aaa' : 'a'.repeat(50) + i}))});
      assert.ok(input.length <= 100_000);
      assert.equal(parseClaude(input, [{id: 'K1', title: 'Özet', abstract: text}]).iddialar.length, 0);
    }
  ];
  for (const [index, run] of hostile.entries()) {
    const start = performance.now();
    run();
    assert.ok(performance.now() - start < 200, `Girdi ${index + 1} süre sınırını aştı.`);
  }
});

test('kısaltılmış alıntılar, tırnaklar ve küçük harfli kimlikler tolere edilir', () => {
  const src = mergeSources([], [{title: 'Başlık', abstract: 'Araştırmada nicel araştırma yöntemlerinden ilişkisel tarama modeli kullanılmıştır. Sonuçlar anlamlıdır.'}]);
  assert.equal(verifyQuote(src[0], 'Araştırmada nicel ... modeli kullanılmıştır.'), true);
  assert.equal(verifyQuote(src[0], '“Sonuçlar anlamlıdır.”'), true);
  assert.equal(verifyQuote(src[0], 'Araştırmada nicel … uydurma bölüm'), false);
  assert.equal(verifyQuote(src[0], '... …'), false);
  const sonuc = parseClaude(JSON.stringify({iddialar: [
    {iddia: 'a', kaynak: ' k1 ', alinti: 'nicel araştırma yöntemlerinden'},
    {iddia: 'b', kaynak: ['K1'], alinti: 'ilişkisel tarama [...] kullanılmıştır'}],
    temalar: [{ad: 'T', kaynaklar: ['k1']}]}), src);
  assert.equal(sonuc.iddialar.length, 2);
  assert.deepEqual(sonuc.temalar[0].kaynaklar, ['K1']);
});

test('3 harften kısa anahtar kelimeler yalnızca tam sözcükle eşleşir', () => {
  const src = mergeSources([], [{title: 'B', abstract: 'İşbirliği ve istatistik kullanıldı. Bu is yükü arttı.'}]);
  const [[hucre]] = ruleMatrix(src, parseThemes('Yöntem: is'));
  assert.equal(hucre.count, 1);
  assert.equal(hucre.evidence, 'Bu is yükü arttı.');
});
