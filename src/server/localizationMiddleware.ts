import type { Request, Response, NextFunction } from 'express';

const GOOGLE_TRANSLATE_URL = 'https://translate.googleapis.com/translate_a/single';

async function translateText(text: string, target: string): Promise<string> {
  const params = new URLSearchParams({ client: 'gtx', sl: 'auto', tl: target, dt: 't', q: text });
  const response = await fetch(`${GOOGLE_TRANSLATE_URL}?${params.toString()}`, {
    headers: { 'User-Agent': 'iPanicLab/1.0' },
    signal: AbortSignal.timeout(9000)
  });
  if (!response.ok) throw new Error(`Translation provider HTTP ${response.status}`);
  const data = await response.json() as any;
  const translated = Array.isArray(data?.[0]) ? data[0].map((part: any[]) => part?.[0] || '').join('') : '';
  if (!translated) throw new Error('Empty translation response');
  return translated;
}

async function translateDiagnosis(diagnosis: any, languageCode: string): Promise<any> {
  if (!diagnosis || typeof diagnosis !== 'object') return diagnosis;
  const clone = structuredClone(diagnosis);
  const leaves: { parent: any; key: string; value: string }[] = [];
  const visit = (value: any) => {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      if (typeof child === 'string' && /\\p{L}/u.test(child) && !/^(?:[A-Z0-9_:-]{2,}|https?:\\/\\/)/.test(child)) {
        leaves.push({ parent: value, key, value: child });
      } else if (child && typeof child === 'object') visit(child);
    }
  };
  visit(clone);
  for (let i = 0; i < leaves.length; i += 10) {
    const batch = leaves.slice(i, i + 10);
    const translated = await Promise.all(batch.map((item) => translateText(item.value, languageCode).catch(() => item.value)));
    batch.forEach((item, index) => { item.parent[item.key] = translated[index]; });
  }
  return clone;
}

export function createLocalizationMiddleware() {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'POST' && req.path === '/i18n/translate') {
      try {
        const { languageCode, texts } = req.body as { languageCode?: string; texts?: string[] };
        if (!languageCode || !Array.isArray(texts) || texts.length > 40 || texts.some((text) => typeof text !== 'string')) {
          return res.status(400).json({ error: 'languageCode and up to 40 text strings are required.' });
        }
        if (languageCode === 'ar' || languageCode === 'en') return res.json({ translations: texts });
        const translations: string[] = [];
        for (let i = 0; i < texts.length; i += 8) {
          const batch = texts.slice(i, i + 8);
          const translated = await Promise.all(batch.map((text) => translateText(text, languageCode).catch(() => text)));
          translations.push(...translated);
        }
        return res.json({ translations });
      } catch {
        return res.status(502).json({ error: 'Translation service temporarily unavailable.' });
      }
    }

    if (
      req.method === 'POST' &&
      (req.path === '/v1/analyze' || req.path === '/ai/analyze') &&
      typeof req.body?.languageCode === 'string' &&
      !['ar', 'en'].includes(req.body.languageCode)
    ) {
      const languageCode = req.body.languageCode;
      const originalJson = res.json.bind(res);
      res.json = ((body: any) => {
        if (!body?.diagnosis) return originalJson(body);
        translateDiagnosis(body.diagnosis, languageCode)
          .then((diagnosis) => originalJson({ ...body, diagnosis }))
          .catch(() => originalJson(body));
        return res;
      }) as typeof res.json;
    }
    next();
  };
}
