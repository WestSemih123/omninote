# OmniNote

**OmniNote**, tamamen tarayıcı içinde (**local-first / IndexedDB**) çalışan, internetsiz kurulabilir (**PWA**) hepsi-bir-arada not defteri ve belge stüdyosudur.

## Özellikler

- **Tam Hibrit Editör (TipTap):** Üst araç çubuğu + seçili metinde yüzen menü + `/` slash komutları + anlık Markdown + ham Markdown (`MD`) geçişi, Tablolar, Toggle, 2–3 Sütun, Kod Blokları, **LaTeX (KaTeX)**, **Mermaid** diyagramları, `/çizim` Mini Çizim bloğu, Sesli Dikte ve Sesli Not.
- **PDF & Tam Ofis Paketi (Sunucusuz):**
  - **PDF Studio:** Okuma, Kalem & Fosforlu çizim, renkli notlar, **PDF → Yan Not Akıllı Alıntı**, PDF Birleştirme (Merge), Sayfa Sıralama, PDF içi metin arama, OCR ve gerçek PDF'e kalıcı kaydetme/indirme (`pdfjs-dist` + `pdf-lib`).
  - **Kelime İşlemci (`.doc`, `.docx`, `.odt`, `.rtf`, `.txt`):** Şerit araç çubuğu, stiller, yazı tipleri, renkler, tablolar, görseller, üst/alt bilgi, bul/değiştir, A4 dikey/yatay baskı ve `.docx`/`.rtf`/`.html` dışa aktarma.
  - **Hesap Tablosu (`.xls`, `.xlsx`, `.ods`, `.csv`):** Çoklu sayfa, **40+ Excel & Türkçe formül** (`=SUM`/`=TOPLA`, `=IF`/`=EĞER`, `=VLOOKUP`/`=DÜŞEYARA`, `=COUNTIF`, `=SUMIF`, vb.), hücre stilleri, sayı/para biçimleri, sıralama, filtreleme, satır dondurma, koşullu biçimlendirme, canlı grafikler ve `.xlsx`/`.ods`/`.csv` dışa aktarma.
  - **Sunum Tasarımcısı (`.ppt`, `.pptx`, `.odp`):** Gerçekçi slayt görüntüleme, sürükle-bırak & boyutlandırma, 9 vektör şekil, düzenlenebilir slayt içi grafikler ve tablolar, slayt düzenleri, geçiş efektleri, sunucu modu (sayaç, konuşmacı notları, lazer) ve `.pptx` dışa aktarma.
- **Medya & Çizim:**
  - **Gelişmiş Çizim Tuvali & Kart Tahtası:** Basınç/hız destekli Dolma Kalem, Kaligrafi, Kurşun Kalem, Fosforlu, Otomatik Şekil Düzeltme, Nesne Silgisi, Kement Seçim, Defter Şablonları, Favori Kalemler ve sürüklenebilir Not Kartları.
  - **Fotoğraf & Video:** Kırpma (Serbest, 1:1, 16:9, 4:3), filtreler, üzerine çizim, **Offline OCR (`Tesseract.js`)**, video hız/kırpma döngüsü, kare yakalama ve zaman damgalı notlar.
  - **Canlı Kod Sandbox:** Anlık HTML/CSS/JS önizleme ve konsol çıktısı.
- **Bilgi Ağı & Üretkenlik:** `[[Backlinks]]`, **Graph View**, **Zihin Haritası**, **Not → Slayt Sunum**, **Kanban / Tablo / Takvim / Galeri**, **Merkezi Görevler**, **Günlük Notlar + Alışkanlıklar + 12 Haftalık Aktivite Isı Haritası**, **Flashcards (Anki SM-2)**, **Pomodoro**, **Hatırlatıcılar**, **Hızlı Yakalama** ve **Gelişmiş Tam Metin Arama**.
- **Güvenlik & Taşınabilirlik:** Parola korumalı **`.nbx` (AES-256-GCM + PBKDF2)** şifreli yedekleme/geri yükleme, tekil not kilitleme, Markdown `.zip` dışa aktarma ve Yerel Klasör Senkronizasyonu.
- **Sunucusuz AI Asistanı (BYOK):** Kendi API anahtarınla not özetleme, düzeltme, otomatik Flashcard üretme ve sohbet.
- **Tasarım, Kısayollar & Çoklu Dil:** **14 hazır tema**, özel tema + Özel CSS, **Arayüz Düzenleme Stüdyosu**, **32 özelleştirilebilir klavye kısayolu** (tıkla-kaydet + `Ctrl+/` rehberi), `Del` ile onaylı silme ve tam **TR / EN / DE** dil desteği.

## Kurulum & Geliştirme

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm run preview
```

## Lisans & Yasal Uyarı

- Bu proje yalnızca **kişisel, eğitim ve ticari olmayan (non-commercial)** kullanım içindir; ayrıntılar için [LICENSE](./LICENSE) dosyasına bakın.
- Yazılım **"olduğu gibi" (AS IS)**, herhangi bir garanti veya sorumluluk kabulü olmaksızın sunulur.
- Tüm üçüncü parti açık kaynak kütüphane lisansları ve marka bağımsızlığı bildirimi için [NOTICE.md](./NOTICE.md) dosyasına bakın. Projede geçen tüm üçüncü parti marka ve format isimleri ilgili hak sahiplerine aittir; herhangi bir resmi bağ veya sponsorluk bulunmamaktadır.
