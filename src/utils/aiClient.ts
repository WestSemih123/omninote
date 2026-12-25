import { db } from '../db/database';

export type AiProvider = 'gemini' | 'openai';

export interface AiConfig {
  provider: AiProvider;
  apiKey: string;
  model: string;
}

export const DEFAULT_AI_CONFIG: AiConfig = {
  provider: 'gemini',
  apiKey: '',
  model: 'gemini-2.5-flash',
};

export async function loadAiConfig(): Promise<AiConfig> {
  const row = await db.settings.get('aiConfig');
  if (row?.value && typeof row.value === 'object') {
    return { ...DEFAULT_AI_CONFIG, ...(row.value as Partial<AiConfig>) };
  }
  return { ...DEFAULT_AI_CONFIG };
}

export async function saveAiConfig(cfg: AiConfig): Promise<void> {
  await db.settings.put({ key: 'aiConfig', value: cfg });
}

export async function callAiProvider(
  cfg: AiConfig,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const key = cfg.apiKey.trim();
  if (!key) {
    throw new Error('Lütfen önce API anahtarını gir (Gemini veya OpenAI).');
  }

  if (cfg.provider === 'gemini') {
    const model = cfg.model.trim() || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(key)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API hatası (${res.status}): ${errText.slice(0, 200)}`);
    }

    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    if (!text) throw new Error('Gemini boş yanıt döndürdü.');
    return text.trim();
  } else {
    const model = cfg.model.trim() || 'gpt-4o-mini';
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI API hatası (${res.status}): ${errText.slice(0, 200)}`);
    }

    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = json.choices?.[0]?.message?.content ?? '';
    if (!text) throw new Error('OpenAI boş yanıt döndürdü.');
    return text.trim();
  }
}
