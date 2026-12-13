import type { Request, Response, NextFunction } from 'express';

const OPENCODE_URL = 'https://opencode.ai/zen/v1/chat/completions';
const API_KEY = process.env.OPENCODE_API_KEY || 'public';

async function askTranslator(system: string, payload: unknown): Promise<any> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);
  try {
    const response = await fetch(OPENCODE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
        'HTTP-Referer': process.env.APP_URL || 'https://ipaniclab.vercel.app',
        'X-Title': 'iPanic Lab Localization',
      },
      body: JSON.stringify({
        model: 'big-pickle',
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: JSON.stringify(payload) },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Translation provider returned HTTP ${response.status}`);
    const data = await response.json() as any;
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('Empty translation response');
    return JSON.parse(content.replace(/^```json\s*/i, '').replace(/\s*```$/, '').trim());
  } finally {
    clearTimeout(timeout);
  }
}

const languageNames: Record<string,string> = {
  ar:'Arabic', en:'English', fr:'French', es:'Spanish', de:'German', it:'Italian',
  pt:'Portuguese', ru:'Russian', zh:'Chinese', ja:'Japanese', ko:'Korean', hi:'Hindi',
  bn:'Bengali', ur:'Urdu', fa:'Persian', tr:'Turkish', he:'Hebrew', nl:'Dutch',
  sv:'Swedish', no:'Norwegian', da:'Danish', fi:'Finnish', pl:'Polish', cs:'Czech',
  id:'Indonesian', ms:'Malay', th:'Thai', vi:'Vietnamese', tl:'Filipino', sw:'Swahili',
  am:'Amharic', ha:'Hausa', yo:'Yoruba', ig:'Igbo', zu:'Zulu', xh:'Xhosa'
};

async function translateDiagnosis(diagnosis: any, languageCode: string) {
  if (!diagnosis || languageCode === 'en') return diagnosis;
  const language = languageNames[languageCode] || `the language with BCP-47 code ${languageCode}`;
  const translated = await askTranslator(
    `You are a professional Apple hardware diagnostics translator. Translate every human-readable value in the supplied JSON into ${language}. Keep the exact JSON structure and all keys unchanged. Preserve iPhone model identifiers, sensor codes (prs0, mic1, tg0b), IC names, board references, rail names, I2C/SPMI/PCIe identifiers, measurements, units, percentages, file names and model IDs exactly. Do not add or remove facts, do not change probabilities or electrical values, and do not invent repair instructions. Return only a JSON object. All user-facing diagnostic prose must be in ${language}.`,
    diagnosis
  );
  // The UI has legacy Arabic/English selectors. Mirror localized prose into both display variants.
  for (const [primary, english] of [
    ['headline','headlineEn'], ['rootCauseAnalysis','rootCauseAnalysisEn'],
    ['riskWarning','riskWarningEn'], ['stepByStepRepairPlan','stepByStepRepairPlanEn']
  ]) {
    if (translated[primary] !== undefined) translated[english] = translated[primary];
  }
  return translated;
}

export function createLocalizationMiddleware() {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'POST' && req.path === '/i18n/translate') {
      try {
        const { languageCode, texts } = req.body as { languageCode?: string; texts?: string[] };
        if (!languageCode || !Array.isArray(texts) || texts.length > 40) {
          return res.status(400).json({ error: 'languageCode and up to 40 texts are required.' });
        }
        if (languageCode === 'en') return res.json({ translations: texts });
        const language = languageNames[languageCode] || `language code ${languageCode}`;
        const result = await askTranslator(
          `Translate each string in the JSON array into ${language}. Return exactly a JSON object with one property "translations", an array of strings in the same order and same length. Preserve technical identifiers, numbers, product names, URLs, code, and placeholders exactly. Translate naturally for a professional Apple iPhone repair diagnostics platform. Do not explain.`,
          { texts }
        );
        if (!Array.isArray(result.translations) || result.translations.length !== texts.length) {
          throw new Error('Translation response shape mismatch');
        }
        return res.json({ translations: result.translations });
      } catch (error) {
        return res.status(502).json({ error: 'Translation service temporarily unavailable.' });
      }
    }

    if (
      req.method === 'POST' &&
      (req.path === '/v1/analyze' || req.path === '/ai/analyze') &&
      typeof req.body?.languageCode === 'string'
    ) {
      const languageCode = req.body.languageCode;
      const originalJson = res.json.bind(res);
      res.json = ((body: any) => {
        if (!body?.diagnosis || languageCode === 'en') return originalJson(body);
        translateDiagnosis(body.diagnosis, languageCode)
          .then((diagnosis) => originalJson({ ...body, diagnosis }))
          .catch(() => originalJson(body));
        return res;
      }) as typeof res.json;
    }
    next();
  };
}
