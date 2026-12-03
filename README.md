# Literatür Matrisi

Ders projesi ve tez önerisi için makale özetlerini bir araya getir, temalara göre karşılaştır ve Claude'un ürettiği iddiaları kaynak alıntıları üzerinden doğrula. Uygulama bağımlılık gerektirmeyen statik bir sitedir.

[Tarayıcıda kullan](https://oguzhankaygin.github.io/literatur-matrisi/)

## Üç kullanım yolu

1. **Çevrimdışı kural modu.** Örnek veriyle başla veya kaynaklarını BibTeX, RIS, JSON ya da başlık ve özet olarak ekle. 2–8 tema yaz. Matris her kaynak için sözcük başı eşleşmelerini sayar ve ilk eşleşen cümleyi gösterir. Sık terimlerden tema fikri alabilir, matrisi Markdown veya CSV olarak indirebilirsin.
2. **Claude'da aç.** Özetlerinle sınırlı bir analiz istemi oluştur, Claude'da yeni sohbet aç ve panodaki istemi yapıştır. Panoya erişilemezse metin alanından kopyala. Kendi Claude hesabını kullan.
3. **Claude'un yanıtını yapıştır.** Kaynak kimlikleri ve alıntılar denetlenir. Her iddiayı ilgili özeti okuyarak doğrula. Markdown raporunda doğrulanmamış iddialar ayrı bir başlıkta yer alır. İddiaları CSV, seçili kaynakları RIS olarak indirebilir veya çalışma çıktısını yazdırabilirsin.

## Gizlilik

Arama sözcükleri yalnızca **Ara** işlemiyle OpenAlex'e, geçici bir sorun halinde Crossref'e gönderilir. İsteğe bağlı OpenAlex anahtarı yalnızca sayfanın belleğinde tutulur ve OpenAlex isteğine eklenir. Claude'a veri aktarımı, istemi öğrencinin sohbetine yapıştırmasıyla gerçekleşir.

Çalışma, açık onay verilirse bu tarayıcıda saklanır. Onayı kaldırmak kaydı kaldırır. **Verilerimi sil** düğmesi kayıtlı çalışmayı ve açık sayfadaki kaynakları, sonuçları ve girişleri temizler.

## Yerel çalıştırma ve testler

```sh
python3 -m http.server -d docs
```

Tarayıcıda `http://localhost:8000/` adresini aç. GitHub Pages için yayın dizini `docs/` olmalıdır.

```sh
npm test
python3 -m unittest discover -s tests
for dosya in docs/*.js docs/lib/*.js; do node --check "$dosya"; done
```

## Kendi tarama betiğini anla

```sh
python3 tara.py "çevrimiçi öğrenme" --adet 20 --yil 2020-2026 --dil tr > kaynaklar.json
```

1. `argparse`, arama metnini, adet, isteğe bağlı yıl aralığı ve dil seçimlerini alır.
2. `urlencode`, parametreleri kodlar. `urllib`, OpenAlex'e süre ve yanıt boyutu sınırlı bir istek gönderir. İsteğe bağlı anahtar `OPENALEX_API_KEY` ortam değişkeninden okunur.
3. OpenAlex'teki ters dizin, her sözcüğün konumlarını verir. Betik sözcükleri 2.000 konuma yerleştirir ve boş konumları atlayarak özeti kurar.
4. Hız sınırı, sunucu hatası veya ağ sorunu olursa betik Crossref'i dener. Crossref'in JATS etiketlerini ayıklar ve HTML varlıklarını metne çevirir.
5. Betik ortak alanları düzenler ve `{"sources": [...]}` biçimindeki sonucu standart çıktıya yazar. Dosyayı sitedeki **JSON dosyası yükle** alanından açabilirsin.

## Sınırlamalar

- OpenAlex anahtarsız isteklere IP adresi başına günlük ücretsiz bir kota verir (yaklaşık 100 arama). Kampüs ağında aynı IP'yi paylaşan öğrenciler kotayı birlikte tüketebilir. Kota dolunca site otomatik olarak Crossref'e geçer. İstersen [OpenAlex ayarlarından](https://openalex.org/settings/api) ücretsiz kişisel anahtar alıp **OpenAlex API anahtarı** alanına girebilirsin. Anahtar yalnızca o sekmenin belleğinde tutulur.
- En fazla 60 kaynak eklenebilir. Servis sonuçları, özetlerin ve üst verilerin sağlayıcıdaki kapsamına bağlıdır. Dil seçildiyse Crossref'te dili belirtilmeyen kayıtlar elenir.
- Kural modu sözcük başı arar. Eş anlamlıları, akademik bağlamı veya araştırma kalitesini çıkarmaz. Alıntı eşleşmesi bir iddianın yorumunu doğrulamaz. Bu adımda öğrenci özeti okur.
- BibTeX ve RIS içe aktarma bibliyografik alanların temel biçimlerini kapsar. BibTeX makroları ve LaTeX dönüşümleri uygulanmaz. Kaynakça, mevcut yazar ve dergi bilgileriyle oluşturulur.
- Site ilk başarılı açılıştan ve önbelleklemeden sonra çevrimdışı kullanılabilir. Ağ araması ve Claude sohbeti bağlantı gerektirir.

## Gerekli bilgiler

Yok.
