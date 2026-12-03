export const examples = [
  ['Ders forumlarında katılım', 'Deniz Kaya', 'Haftalık yazılı geri bildirim katılımı artırdı. Öğrenciler anonim soru seçeneğinin motivasyonlarını desteklediğini belirtti.'],
  ['Akran çalışması ve ilgi', 'Ece Demir', 'Akran çalışması ilk haftalarda ilgi düzeyini yükseltti. Grup üyelerinin eşit katılımı dönem boyunca korunamadı.'],
  ['Çevrimiçi quizlerde geri bildirim', 'Umay Aydın', 'Anında geri bildirim yanlışların fark edilmesini kolaylaştırdı. Quiz sıklığı ile motivasyon arasında belirgin ilişki bulunmadı.'],
  ['Kısa videolarla ders hazırlığı', 'Bora Yılmaz', 'Altyazılı kısa videolar öğrencilerin hazırlık süresini azalttı. Videoların bilgi hatırlama üzerindeki etkisi ölçülmedi.'],
  ['Proje ekiplerinde görev paylaşımı', 'Aslı Arslan', 'Dönüşümlü görev paylaşımı katılım farklılıklarını azalttı. Yazılı öz değerlendirme, ekipteki geri bildirim kalitesini artırdı.'],
  ['Ders günlüklerinde motivasyon', 'Ekin Şen', 'Haftalık hedef yazan öğrenciler daha yüksek motivasyon bildirdi. Çalışma tek bir ders grubunda yürütüldü.']
].map(([title, author, abstract], index) => ({title, authors: [author], abstract,
  year: 2021 + index % 4, language: 'tr', example: true}));
