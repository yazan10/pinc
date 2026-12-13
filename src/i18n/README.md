# iPanic Lab localization

- `languages.ts` is the language catalog (165 BCP-47/ISO language tags).
- `runtime.ts` adds a persistent language picker, updates document direction for RTL scripts, and translates interface text in small batches.
- `locales/ar.json` and `locales/en.json` contain the base language UI labels.
- UI translations are generated on demand by the configured OpenCode translation model and cached in the browser per language. This avoids shipping hundreds of incomplete, duplicated JSON files.
- The analysis request carries the selected `languageCode`; the API translates the complete structured diagnosis while preserving technical identifiers, measurements, rail names, and model IDs.
- Translation requires the OpenCode endpoint to be reachable. If it is unavailable, the original text remains visible and analysis still returns its original diagnosis.
- Technical identifiers and raw crash-log content are not translated.
