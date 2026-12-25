# OmniNote — Özellik ve Yol Haritası (`FEATURES.md`)

> Bu dosya, uygulamanın tüm planlanan özelliklerini tek bir yerde tutmak ve geliştirme sürecinde hiçbir detayı atlamamak için oluşturulmuştur.

---

## 🎯 Temel Mimari & Kararlar

- **Platform:** Web Uygulaması (masaüstü ve mobil tarayıcı uyumlu, **PWA** destekli tam offline kurulum ve çalışma)
- **Editör Yaklaşımı:** Tam Hibrit — hem **Arayüz (Toolbar/Menü)**, hem **`/` (Slash) Komutları**, hem de **Markdown kısayolları/sözdizimi** ile çalışır.
- **Veri Saklama (Yerel):**
  - Tüm notlar, çalışma alanları, klasörler, etiketler, çizimler, ofis belgeleri, alışkanlıklar, flashcard'lar ve medya ekleri tarayıcı içinde **IndexedDB (Dexie)** üzerinde saklanır.
  - Chrome/Edge tarayıcılarında **Yerel Klasör Senkronizasyonu (File System Access API)**.
  - Veri modeli ileride sunucu / bulut senkronizasyonu eklenebilecek şekilde (UUID, `updatedAt`, `deletedAt`, versiyonlama) tasarlandı.
- **Taşınabilirlik & Şifreli Dışa/İçe Aktarma:**
  - Tüm çalışma alanı kullanıcının belirlediği **şifre ile şifrelenerek** (Web Crypto API — AES-256-GCM + PBKDF2) tek bir `.nbx` dosyası olarak dışa aktarılır ve başka bir tarayıcı/cihazda geri yüklenir.

---

## 1. Tasarım, Arayüz (UI/UX) & Tema Sistemi

- [x] **Göz Yormayan, Premium Arayüz:** Ferah boşluk kullanımı, net tipografi hiyerarşisi, yumuşak mikro animasyonlar, daraltılabilir kenar çubuğu ve temiz yazım alanı
- [x] **14 Hazır Tema Koleksiyonu (Tek Tıkla Değiştirme):**
  - *Aydınlık Temalar (6):* Pure Light, Warm Paper, Nord Light, Sakura Blossom, Matcha Garden, Solarized Light
  - *Karanlık Temalar (8):* Midnight Dark, Obsidian Charcoal, Nord Dark, Dracula, Catppuccin Mocha, Tokyo Night, Forest Night, AMOLED Black
  - *Sistem Senkronu:* İşletim sistemi temasına göre otomatik geçiş
- [x] **Arayüz Düzenleme Stüdyosu (UI Layout):** Kenar çubuğu konumu (Sol/Sağ), kenar çubuğu genişliği (`220px–360px`), köşe stili (Keskin/Modern/Yumuşak) ve araç/durum çubuğu öğelerini açıp kapatma
- [x] **Kişiselleştirilebilir Tema Motoru:**
  - Vurgu rengi (Accent Color) paleti ve özel renk seçici
  - Yazı tipi seçimi (Sans-serif, Serif, Monospace), yazı boyutu ve satır yüksekliği ayarları
  - Sayfa genişliği seçimi (Dar, Standart, Tam Genişlik) ve arayüz yoğunluğu (Rahat / Kompakt)
  - Kendi özel temasını kaydetme, tema paketini JSON olarak dışa/içe aktarma
- [x] **Özel CSS & Kısayol Özelleştirme:** İleri düzey kullanıcılar için özel CSS snippet ekleme ve Ayarlar > Kısayollar sekmesinden klavye kısayollarını özelleştirme
- [x] **Sayfa Görselleştirme:** Her not için kapak görseli (gradient) ve özel ikon/emoji
- [x] **İlk Açılış Rehberi (Interactive Tutorial):** "Bir daha gösterme" seçeneğine basılana kadar her açılışta çıkan 4 adımlı rehber
- [x] **Çoklu Dil Desteği (i18n):** Türkçe (TR), İngilizce (EN) ve Almanca (DE) tam arayüz & rehber desteği

---

## 2. Hibrit Editör (Arayüz + `/` Komutu + Markdown)

- [x] **Üçlü yazım desteği + Notion Güçleri:**
  - Sabit üst biçimlendirme araç çubuğu + **Seçili Metinde Yüzen Menü (Floating Bubble Toolbar)**
  - `/` yazınca açılan aranabilir blok ekleme menüsü (Slash Commands)
  - Anlık Markdown kısayolları (`# `, `- `, `[] `, `> `, `` ``` ``, `**kalın**`, `*italik*`, `~~üstü çizili~~`, `` `kod` ``)
  - **Toggle (Açılır-Kapanır) bloğu**, **2–3 Sütunlu Sayfa Düzeni**, **Blok Yukarı/Aşağı Taşıma** ve **`/çizim` Mini Çizim/İmza Bloğu**
- [x] **Metin biçimlendirme:** Başlıklar (H1–H6), kalın, italik, altı çizili, üstü çizili, satır içi kod, vurgulama (highlight)
- [x] **Listeler:** Madde işaretli, numaralı, iç içe geçebilen görev listesi (Checklist / To-Do)
- [x] **Kaynak/Markdown Modu geçişi:** Ham Markdown görünümü ile görsel editör arasında tek tıkla geçiş (`Turndown` ↔ `marked`)

---

## 3. Zengin İçerik Blokları, Medya, Çizim & Kod

- [x] **Kod Blokları & Canlı Kod Çalıştırma (Live Code Sandbox):**
  - Syntax highlighting (`lowlight`) + kod bloğu
  - HTML/CSS/JavaScript kodlarını doğrudan sandboxed önizleme ve konsol çıktısıyla çalıştırma
- [x] **Tablolar:** Düzenlenebilir, boyutlandırılabilir tablolar
- [x] **Çağrı Kutuları (Callout / Alıntı):** Vurgulu bilgi/alıntı kutuları
- [x] **Matematik Formülleri:** **LaTeX / KaTeX** denklem desteği
- [x] **Diyagramlar:** **Mermaid** diyagram desteği (akış şeması, sekans, grafik vb.)
- [x] **Medya & Dosya İçe Aktarma + Düzenleme:**
  - **Fotoğraf Düzenleyici:** **Kırpma (Serbest, 1:1, 16:9, 4:3)**, döndürme, yatay/dikey çevirme, parlaklık/kontrast/doygunluk/siyah-beyaz filtreleri, üzerine serbest çizim, kalıcı kaydetme ve PNG indirme
  - **Video Oynatıcı & Düzenleyici:** Oynatma hızı, başlangıç/bitiş kırpma döngüsü, videodan kare yakalama, zaman damgalı notlar ve video indirme
  - Sürükle-bırak veya "İçe Aktar" butonuyla çoklu dosya yükleme
- [x] **Offline OCR (Görselden Metin Okuma):** `Tesseract.js` ile tarayıcıda internetsiz olarak görsellerden Türkçe/İngilizce metin çıkarıp nota ve arama indeksine ekleme
- [x] **Sesli Not & Konuşarak Not Alma (Speech-to-Text):** Tarayıcıdan ses kaydı + Web Speech API ile konuşarak yazıya dökme
- [x] **Samsung Notes Çizim Motoru + Obsidian Canvas:**
  - Stylus/S-Pen basınç & hız destekli **Dolma Kalem**, **Kaligrafi**, **Kurşun Kalem**, **Fosforlu Kalem**, **Otomatik Şekil Düzeltme (Shape Assist)**, **Nesne Silgisi**, **Kement Seçim (Lasso — taşı/sil)**
  - **Defter Şablonları** (Çizgili, Kareli, Noktalı, Boş Beyaz, Koyu Tahta) ve **Favori Kalemler Çubuğu**
  - **Obsidian Canvas:** Mevcut notları sürüklenebilir kartlar olarak tahtaya ekleyip oklarla bağlama

---

## 4. PDF & Ofis Belgeleri (Word, Excel, PowerPoint)

- [x] **PDF Görüntüleme & Düzenleme:**
  - **PDF → Yan Not Akıllı Alıntı:** Tek tıkla PDF'in yanına (Split View) bağlı not açma ve PDF notlarını `[PDF • s.X]` sayfa referansıyla doğrudan sağdaki nota aktarma
  - PDF üzerinde **Kalem ve Fosforlu Kalem (Highlighter) ile serbest çizim**, renkli not ekleme, geri alma, **PDF Birleştirme (Merge)**, **Sayfa Sıralama**, **PDF İçi Metin Arama**, OCR ile sayfa metnini okuma, sayfa döndürme, sayfa silme, kalıcı kaydetme ve düzenlenmiş PDF dışa aktarma (`pdf-lib`)
- [x] **Word (`.docx`) Desteği:**
  - `.docx` dosyalarını içeri aktarıp zengin editörde doğrudan düzenleme (`mammoth`)
  - Düzenlenmiş belgeyi `.docx` (Word) formatında dışa aktarma (`docx`)
- [x] **Excel (`.xlsx` / `.csv`) Desteği:**
  - Uygulama içi çoklu sayfalı etkileşimli elektronik tablo editörü: satır/sütun ekleme, formüller (`=SUM`, `=AVERAGE`, `=MIN`, `=MAX`, `=COUNT`, aritmetik) ve **Otomatik Grafik (Çubuk / Çizgi / Pasta)**
  - `.xlsx` ve `.csv` dosyalarını açma, düzenleme ve tekrar `.xlsx` / `.csv` olarak dışa aktarma (`xlsx`)
- [x] **PowerPoint (`.pptx`) & Sunum Desteği:**
  - Slayt oluşturma ve düzenleme (başlık, metin, görsel, arka plan temaları, konuşmacı notları)
  - `.pptx` dosyalarını içeri aktarma ve hazırlanan sunumu `.pptx` olarak dışa aktarma (`pptxgenjs`)
  - Tam ekran sunum (Slideshow) modu
  - **Not → Slayt Hızlı Sunum:** Normal bir notu `---` ayırıcılarıyla tek tıkla sunuma dönüştürme

---

## 5. Organizasyon, Bilgi Ağı, Öğrenme & Görünümler

- [x] **Çoklu Çalışma Alanı (Workspaces / Vaults):** "İş", "Okul", "Kişisel" gibi tamamen izole çalışma alanları
- [x] **Hiyerarşik Yapı:** Klasörler ve sınırsız iç içe alt sayfalar
- [x] **Etiketler (`#etiket`), Favoriler ve Sabitleme (Pin)**
- [x] **Çift Yönlü Bağlantılar (Backlinks):** `[[Not Adı]]` otomatik tamamlama ve sağ panelde referans veren notlar listesi
- [x] **Graph View (Bilgi Ağı Grafiği):** Notlar, alt sayfalar, `[[bağlantılar]]` ve `#etiketler` arası interaktif grafik ve filtreleme
- [x] **Not → Zihin Haritası (Mind Map) Dönüşümü:** Herhangi bir notun başlık hiyerarşisini tek tıkla Zihin Haritasına çevirme
- [x] **Veritabanı / Çoklu Görünümler:**
  - **Kanban Panosu** (sürükle-bırak durum kolonları)
  - **Tablo Görünümü** (durum, öncelik, tarih, etiket)
  - **Takvim Görünümü**
  - **Galeri (Kart) Görünümü**
- [x] **Flashcard & Aralıklı Tekrar (Anki SM-2):** Bilgi kartı oluşturma ve aralıklı tekrar çalışma modu
- [x] **Şablonlar (Templates):** Hazır şablonlar (Günlük, Toplantı, Proje, Cornell Ders, Kitap Özeti) + `{{tarih}}`, `{{saat}}`, `{{gun}}` değişkenleri
- [x] **Günlük Notlar (Daily Notes), Alışkanlık Takibi & Yazma Isı Haritası (Activity Heatmap):** Tek tıkla bugünün notu + 7 günlük alışkanlık tablosu + **12 haftalık GitHub/Obsidian tarzı aktivite ısı haritası**

---

## 6. Arama, Üretkenlik & Çalışma Alanı Araçları

- [x] **Komut Paleti (`Ctrl+K`) & Gelişmiş Tam Metin Arama Ekranı (`Ctrl+Shift+F`):** Tür filtreli ve sarı vurgulu önizlemeli tam metin arama + **Tarayıcı Hatırlatıcıları & Bildirimler (Web Notifications API)**
- [x] **Sekmeli ve Çift Panel Çalışma (Tabs & Split View):** İki belgeyi yan yana açabilme
- [x] **Otomatik İçindekiler (Table of Contents) & İstatistikler:** Sağ panelde otomatik TOC, kelime/karakter sayısı ve tahmini okuma süresi
- [x] **Odak Modu (Zen Mode) & Pomodoro Sayacı:** Dikkat dağıtmadan yazma + 25/5dk entegre Pomodoro sayacı
- [x] **Hızlı Yakalama (Quick Capture — `Ctrl+Shift+N`):** Her ekrandan anlık fikir notu düşme
- [x] **Merkezi Görev Görünümü:** Tüm notların içindeki yapılacaklar listelerini tek ekranda toplama ve işaretleme
- [x] **Sürüm Geçmişi (Snapshots) & Çöp Kutusu:** Not sürümlerini kaydedip geri dönme, silinen notları çöp kutusundan kurtarma

---

## 7. Veri Saklama, Güvenlik & İçe/Dışa Aktarma

- [x] **PWA & Tam Offline Çalışma:** Tarayıcıdan uygulama gibi kurulabilme, internetsiz tam erişim
- [x] **Yerel Depolama (IndexedDB):** Tüm metin, medya, çizim ve ofis dosyaları tarayıcıda güvenle saklanır
- [x] **Yerel Klasör Senkronizasyonu (File System Access API):** Chrome/Edge'de doğrudan yerel klasöre `.md` kaydetme
- [x] **Şifreli Yedekleme (Encrypted `.nbx` Export/Import):**
  - Kullanıcı parolası ile AES-256-GCM + PBKDF2 şifreli tek dosya (`.nbx`) dışa/içe aktarma
  - İçe aktarma sırasında "Mevcutlarla Birleştir" veya "Üzerine Yaz" seçenekleri
- [x] **Tekil Not Kilitleme:** Uygulama içinde hassas notları AES-256-GCM şifreyle kilitleme/açma
- [x] **Standart Formatlarda İçe/Dışa Aktarma:**
  - Dışa aktarma: Markdown (`.md` / `.zip` — Obsidian/Notion uyumlu), Word (`.docx`), Excel (`.xlsx` / `.csv`), PowerPoint (`.pptx`), PDF (`.pdf`), PNG, JSON
  - İçe aktarma: `.pdf`, `.docx`, `.xlsx`, `.xls`, `.csv`, `.pptx`, Fotoğraf, Video, `.md`, `.txt`, `.nbx`

---

## 8. Gelecek Fazlar (Sunucu / Bulut Eklendiğinde)

- [ ] Kullanıcı hesapları ve kimlik doğrulama
- [ ] Cihazlar arası gerçek zamanlı senkronizasyon (tercihen uçtan uca şifreli — E2EE)
- [ ] Link ile salt okunur paylaşım (Publish to Web)
- [ ] Gerçek zamanlı ortak çalışma (Multiplayer / CRDT)
- [x] **Sunucusuz AI Asistanı (BYOK — Gemini / OpenAI API):** Kendi API anahtarınla notu özetleme, yazıyı düzeltme, nottan otomatik Flashcard üretme, görev çıkarma ve not bağlamıyla sohbet (anahtar sadece yerel IndexedDB'de saklanır)
