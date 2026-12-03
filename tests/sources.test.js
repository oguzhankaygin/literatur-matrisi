import test from 'node:test';
import assert from 'node:assert/strict';
import {rebuildAbstract, openAlexSources, searchWorks} from '../docs/lib/openalex.js';
import {stripJats} from '../docs/lib/crossref.js';
import {parseBibtex} from '../docs/lib/bibtex.js';
import {parseRis} from '../docs/lib/ris.js';
import {mergeSources, source, doiUrl} from '../docs/lib/normal.js';

test('OpenAlex: eksik konumlar, sıra, üst sınır ve geçersiz konumlar', () => {
  assert.equal(rebuildAbstract({dünya: [2, 1999, 2000], Merhaba: [0, '1', -1], yok: 3}), 'Merhaba dünya dünya');
  assert.equal(rebuildAbstract(['hatalı']), '');
  assert.equal(rebuildAbstract({söz: Array.from({length: 2010}, (_, i) => i)}).split(' ').length, 2000);
  assert.deepEqual(openAlexSources({results: [{title: []}, null]}, 10), []);
  assert.equal(source({title: 'Eser', year: {toString: null}}).year, null);
});
test('Crossref: JATS, satır ayrımı, tırnaklı nitelik ve varlıklar', () => {
  assert.equal(stripJats('<jats:p>A &amp; B <jats:italic>ölç</jats:italic>tü.</jats:p><jats:p x="a>b">&#304; &lt; 2</jats:p>'), 'A & B ölçtü. İ < 2');
  assert.equal(stripJats('a < 2 &bogus;'), 'a < 2 &bogus;');
  assert.equal(stripJats({}), '');
});
test('BibTeX: iç içe parantezler, çok satır, birden çok kayıt ve eksik alanlar', () => {
  const records = parseBibtex(`
@article{k, title={Ölçümde {Yeni {Yöntem}}}, author="Kaya, Deniz and Ece Demir",
abstract = {Özet
ikinci satır}, year=2024, doi={10.1000/test}}
@article{h, title="İkinci"} @misc{eksik, year=2000}`);
  assert.equal(records.length, 2);
  assert.equal(records[0].title, 'Ölçümde Yeni Yöntem');
  assert.deepEqual(records[0].authors, ['Kaya, Deniz', 'Ece Demir']);
  assert.equal(records[0].abstract, 'Özet ikinci satır');
  assert.equal(records[0].year, 2024);
  assert.equal(records[1].year, null);
  assert.deepEqual(parseBibtex('title={sahte} @{}'), []);
});
test('RIS: devam satırları, eksik alan, yinelenen yazar ve alternatif başlık', () => {
  const records = parseRis('TY  - JOUR\r\nTI  - İlk\r\nAU  - Kaya, Deniz\r\nAU  - Demir, Ece\r\nAB  - Bir\r\n  devam\r\nPY  - 2020/01/01\r\nER  -\r\nTY  - JOUR\nT1  - İkinci\nER  -\nTY  - JOUR\nPY  - 2000');
  assert.equal(records.length, 2);
  assert.equal(records[0].abstract, 'Bir devam');
  assert.equal(records[0].authors.length, 2);
  assert.equal(records[0].year, 2020);
  assert.equal(records[1].abstract, '');
  assert.deepEqual(parseRis('TI ---\n---\nPY  - 2000'), []);
});
test('DOI, normalize başlık, seçili durum ve 60 kaynak sınırı', () => {
  const first = mergeSources([], [{title: 'İLK: çalışma', doi: '10.1234/Ab', authors: ['D. Kaya']}]);
  first[0].selected = false;
  const merged = mergeSources(first, [
    {title: 'Başka', doi: 'https://doi.org/10.1234/ab', abstract: 'Özet'},
    {title: 'ilk çalışma', year: 2024}, {title: 'Bağımsız'}
  ]);
  assert.deepEqual(merged.map(item => item.id), ['K1', 'K2']);
  assert.equal(merged[0].abstract, 'Özet');
  assert.equal(merged[0].year, 2024);
  assert.equal(merged[0].selected, false);
  assert.equal(mergeSources(merged, Array.from({length: 65}, (_, index) => ({title: 'Eser ' + index}))).length, 60);
  assert.equal(doiUrl('javascript:alert(1)'), '');
  assert.equal(doiUrl('10.1234/a?b'), 'https://doi.org/10.1234/a%3Fb');
});
test('OpenAlex 429 → Crossref; anahtar ve kişisel bilgi yedeğe gitmez', async () => {
  const requests = [];
  const fake = async (input, options) => {
    requests.push(new URL(input));
    assert.ok(options.signal instanceof AbortSignal);
    if (requests.length === 1) return new Response('', {status: 429});
    return Response.json({message: {items: [
      {title: ['Türkçe'], abstract: '<jats:p>Özet &amp; yöntem</jats:p>', language: 'tr-TR'},
      {title: ['English'], abstract: 'Abstract', language: 'en'},
      {title: 'invalid', abstract: 'irrelevant', language: 'tr'}
    ]}});
  };
  const result = await searchWorks({query: 'ilgi', count: 20, from: '2020', to: '2026', language: 'tr', apiKey: 'test-key'}, fake);
  assert.equal(result.provider, 'Crossref');
  assert.deepEqual(result.sources.map(item => item.abstract), ['Özet & yöntem']);
  assert.equal(requests[0].searchParams.get('filter'), 'has_abstract:true,publication_year:2020-2026,language:tr');
  assert.equal(requests[0].searchParams.get('api_key'), 'test-key');
  assert.equal(requests[1].searchParams.get('filter'), 'has-abstract:true,from-pub-date:2020,until-pub-date:2026');
  assert.ok(requests.every(url => !url.searchParams.has('mailto')));
  assert.ok(!requests[1].searchParams.has('api_key'));
});
test('Normal OpenAlex yanıtı ve 400 durumunda yedeksiz hata', async () => {
  const options = {query: 'ilgi', count: 10};
  const result = await searchWorks(options, async () =>
    Response.json({results: [{title: 'Başlık', abstract_inverted_index: {Özet: [0]}}]}));
  assert.equal(result.sources[0].abstract, 'Özet');
  let calls = 0;
  await assert.rejects(searchWorks(options, async () => {
    calls++;
    return new Response('', {status: 400});
  }), {status: 400});
  assert.equal(calls, 1);
});
