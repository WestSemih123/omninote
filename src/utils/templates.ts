import type { NoteTemplate } from '../types';

export const BUILTIN_TEMPLATES: NoteTemplate[] = [
  {
    id: 'tpl-daily',
    name: 'Günlük Not (Daily Note)',
    icon: '☀️',
    description: 'Tarihli günlük plan, öncelikler ve gün sonu değerlendirmesi',
    isBuiltin: true,
    content: `<h1>📅 Günlük Not — {{tarih}} ({{gun}})</h1>
<p><em>Oluşturulma saati: {{saat}}</em></p>
<h2>🎯 Bugünün 3 Ana Hedefi</h2>
<ul data-type="taskList">
  <li data-type="taskItem" data-checked="false"><p>En önemli görev 1</p></li>
  <li data-type="taskItem" data-checked="false"><p>Önemli görev 2</p></li>
  <li data-type="taskItem" data-checked="false"><p>Önemli görev 3</p></li>
</ul>
<h2>📝 Notlar & Düşünceler</h2>
<p></p>
<h2>🌙 Gün Sonu Değerlendirmesi</h2>
<p>Bugün neler iyi gitti?</p>`,
  },
  {
    id: 'tpl-meeting',
    name: 'Toplantı Notu',
    icon: '🤝',
    description: 'Katılımcılar, gündem, alınan kararlar ve aksiyon maddeleri',
    isBuiltin: true,
    content: `<h1>🤝 Toplantı Notu — {{tarih}}</h1>
<p><strong>Saat:</strong> {{saat}} &nbsp;|&nbsp; <strong>Katılımcılar:</strong> </p>
<h2>📋 Gündem</h2>
<ul><li>Konu 1</li><li>Konu 2</li></ul>
<h2>💡 Alınan Kararlar</h2>
<blockquote><p>Önemli kararları buraya özetle.</p></blockquote>
<h2>✅ Aksiyon Maddeleri</h2>
<ul data-type="taskList">
  <li data-type="taskItem" data-checked="false"><p>Görev — Sorumlu — Tarih</p></li>
</ul>`,
  },
  {
    id: 'tpl-project',
    name: 'Proje Planı',
    icon: '🚀',
    description: 'Amaç, kapsam, kilometre taşları ve riskler',
    isBuiltin: true,
    content: `<h1>🚀 Proje Planı</h1>
<p><strong>Başlangıç:</strong> {{tarih}} &nbsp;|&nbsp; <strong>Durum:</strong> Planlama</p>
<h2>🎯 Amaç & Vizyon</h2>
<p>Bu proje hangi problemi çözüyor?</p>
<h2>🗺️ Kilometre Taşları</h2>
<ul data-type="taskList">
  <li data-type="taskItem" data-checked="false"><p>Faz 1 — Araştırma ve Tasarım</p></li>
  <li data-type="taskItem" data-checked="false"><p>Faz 2 — Geliştirme</p></li>
  <li data-type="taskItem" data-checked="false"><p>Faz 3 — Test ve Yayın</p></li>
</ul>
<h2>⚠️ Riskler & Notlar</h2>
<p></p>`,
  },
  {
    id: 'tpl-study',
    name: 'Ders & Çalışma Notu (Cornell)',
    icon: '📚',
    description: 'Anahtar kavramlar, detaylı notlar ve özet bölümü',
    isBuiltin: true,
    content: `<h1>📚 Ders Notu — {{tarih}}</h1>
<h2>🔑 Anahtar Kavramlar & Sorular</h2>
<ul><li>Kavram 1:</li><li>Kavram 2:</li></ul>
<h2>📖 Detaylı Notlar</h2>
<p></p>
<h2>✨ Kısa Özet</h2>
<blockquote><p>Konunun en önemli 3 cümlesi...</p></blockquote>`,
  },
  {
    id: 'tpl-book',
    name: 'Kitap / Makale Özeti',
    icon: '📖',
    description: 'Yazar, ana fikirler, sevilen alıntılar ve çıkarımlar',
    isBuiltin: true,
    content: `<h1>📖 Kitap Özeti</h1>
<p><strong>Yazar:</strong> &nbsp;|&nbsp; <strong>Tarih:</strong> {{tarih}} &nbsp;|&nbsp; <strong>Puan:</strong> ⭐⭐⭐⭐⭐</p>
<h2>💡 3 Cümlede Kitap</h2>
<p></p>
<h2>💬 Sevilen Alıntılar</h2>
<blockquote><p>"..."</p></blockquote>
<h2>🚀 Hayatıma Uygulayacaklarım</h2>
<ul data-type="taskList">
  <li data-type="taskItem" data-checked="false"><p>Uygulama fikri</p></li>
</ul>`,
  },
];

export function renderTemplateVariables(text: string): string {
  const now = new Date();
  const tarih = now.toISOString().slice(0, 10);
  const saat = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const gun = now.toLocaleDateString('tr-TR', { weekday: 'long' });
  const yil = String(now.getFullYear());

  return text
    .replace(/\{\{tarih\}\}/gi, tarih)
    .replace(/\{\{date\}\}/gi, tarih)
    .replace(/\{\{saat\}\}/gi, saat)
    .replace(/\{\{time\}\}/gi, saat)
    .replace(/\{\{gun\}\}/gi, gun)
    .replace(/\{\{day\}\}/gi, gun)
    .replace(/\{\{yil\}\}/gi, yil);
}
