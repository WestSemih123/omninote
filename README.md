# OmniNote

**OmniNote**, tamamen tarayıcı içinde (**local-first / IndexedDB**) çalışan, internetsiz kurulabilir (**PWA**) hepsi-bir-arada not defteri ve belge stüdyosudur.

## Özellikler

- **Tam Hibrit Editör (TipTap):** Üst araç çubuğu + seçili metinde yüzen menü + `/` slash komutları + anlık Markdown + ham Markdown (`MD`) geçişi, Tablolar, Toggle, 2–3 Sütun, Kod Blokları, **LaTeX (KaTeX)**, **Mermaid** diyagramları, `/çizim` Mini Çizim bloğu, Sesli Dikte ve Sesli Not.
- **PDF & Ofis Paketi (Sunucusuz):**
  - **PDF Studio:** Okuma, Kalem & Fosforlu çizim, renkli notlar, **PDF → Yan Not Akıllı Alıntı**, PDF Birleştirme (Merge), Sayfa Sıralama, PDF içi metin arama, OCR ve gerçek PDF'e kalıcı kaydetme/indirme (`pdfjs-dist` + `pdf-lib`).
  - **Word (`.docx`):** İçe aktarma, zengin düzenleme ve `.docx` dışa aktarma.
  - **Excel (`.xlsx` / `.csv`):** Çoklu sayfa, formüller (`=SUM`, `=AVERAGE`, `=MIN`, `=MAX`, `=COUNT`, aritmetik) ve **Otomatik Grafik (Çubuk / Çizgi / Pasta)**.
  - **PowerPoint (`.pptx`):** Slayt düzenleme, tam ekran sunum modu ve `.pptx` dışa aktarma.
- **Medya & Çizim:**
  - **Samsung Notes Çizim Motoru + Obsidian Canvas:** Basınç/hız destekli Dolma Kalem, Kaligrafi, Kurşun Kalem, Fosforlu, Otomatik Şekil Düzeltme, Nesne Silgisi, Kement Seçim, Defter Şablonları, Favori Kalemler ve sürüklenebilir Not Kartları.
  - **Fotoğraf & Video:** Kırpma (Serbest, 1:1, 16:9, 4:3), filtreler, üzerine çizim, **Offline OCR (`Tesseract.js`)**, video hız/kırpma döngüsü, kare yakalama ve zaman damgalı notlar.
  - **Canlı Kod Sandbox:** Anlık HTML/CSS/JS önizleme ve konsol çıktısı.
- **Bilgi Ağı & Üretkenlik:** `[[Backlinks]]`, **Graph View**, **Zihin Haritası**, **Not → Slayt Sunum**, **Kanban / Tablo / Takvim / Galeri**, **Merkezi Görevler**, **Günlük Notlar + Alışkanlıklar + 12 Haftalık Aktivite Isı Haritası**, **Flashcards (Anki SM-2)**, **Pomodoro**, **Hatırlatıcılar**, **Hızlı Yakalama** ve **Gelişmiş Tam Metin Arama**.
- **Güvenlik & Taşınabilirlik:** Parola korumalı **`.nbx` (AES-256-GCM + PBKDF2)** şifreli yedekleme/geri yükleme, tekil not kilitleme, Markdown `.zip` (Obsidian/Notion uyumlu) ve Yerel Klasör Senkronizasyonu.
- **Sunucusuz AI Asistanı (BYOK):** Kendi Google Gemini veya OpenAI API anahtarınla not özetleme, düzeltme, otomatik Flashcard üretme ve sohbet.
- **Tasarım & Çoklu Dil:** **14 hazır tema**, özel tema + Özel CSS, **Arayüz Düzenleme Stüdyosu** (sol/sağ kenar çubuğu, genişlik, köşe stili, modül görünürlüğü), özelleştirilebilir kısayollar ve tam **TR / EN / DE** dil desteği.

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

## Yayınlama (Deploy)

Bu proje tamamen statik bir SPA + PWA uygulamasıdır; `dist/` klasörünü **Vercel**, **Netlify** veya **GitHub Pages** üzerinde ücretsiz yayınlayabilirsin.
