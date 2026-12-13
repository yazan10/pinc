import { RTL_LANGUAGES } from './languages';

type TranslationResponse = { translations?: string[] };
const STORAGE_KEY = 'ipaniclab.language';
const CACHE_PREFIX = 'ipaniclab.translation.';
let originals = new WeakMap<Text, string>();
let activeLanguage = localStorage.getItem(STORAGE_KEY) || 'ar';
let pending = false;
let observer: MutationObserver | null = null;
let installed = false;

function applyDirection() {
  document.documentElement.lang = activeLanguage;
  document.documentElement.dir = RTL_LANGUAGES.has(activeLanguage) ? 'rtl' : 'ltr';
}

function restoreOriginalText() {
  document.querySelectorAll('body *').forEach((element) => {
    if (element.closest('[data-no-translate]')) return;
    element.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const textNode = node as Text;
        const original = originals.get(textNode);
        if (original !== undefined) textNode.textContent = original;
      }
    });
  });
}

function collectTextNodes(): Text[] {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent || parent.closest('script,style,textarea,pre,code,svg,[data-no-translate]')) return NodeFilter.FILTER_REJECT;
      const value = node.textContent?.trim() || '';
      if (!value || !/\p{L}/u.test(value) || value.length < 2 || /^[\d\W_]+$/.test(value)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  return nodes;
}

async function translateBatch(nodes: Text[], language: string) {
  const source = nodes.map((node) => {
    if (!originals.has(node)) originals.set(node, node.textContent || '');
    return originals.get(node) || '';
  });
  const cacheKey = CACHE_PREFIX + language;
  let cache: Record<string,string> = {};
  try { cache = JSON.parse(localStorage.getItem(cacheKey) || '{}'); } catch {}
  const missing = [...new Set(source.filter((value) => value && !cache[value]))];
  for (let start = 0; start < missing.length; start += 20) {
    const chunk = missing.slice(start, start + 20);
    try {
      const response = await fetch('/api/i18n/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ languageCode: language, texts: chunk })
      });
      if (!response.ok) continue;
      const data = await response.json() as TranslationResponse;
      (data.translations || []).forEach((translated, index) => {
        if (translated && chunk[index]) cache[chunk[index]] = translated;
      });
    } catch {}
  }
  try { localStorage.setItem(cacheKey, JSON.stringify(cache)); } catch {}
  nodes.forEach((node, index) => {
    const translated = cache[source[index]];
    if (translated && node.isConnected) node.textContent = translated;
  });
}

function translateVisibleText() {
  if (pending || activeLanguage === 'ar' || activeLanguage === 'en') return;
  pending = true;
  requestAnimationFrame(async () => {
    const nodes = collectTextNodes();
    for (let i = 0; i < nodes.length; i += 20) {
      if (activeLanguage === 'ar' || activeLanguage === 'en') break;
      await translateBatch(nodes.slice(i, i + 20), activeLanguage);
    }
    pending = false;
  });
}

function setLanguage(language: string) {
  activeLanguage = language || 'ar';
  try { localStorage.setItem(STORAGE_KEY, activeLanguage); } catch {}
  applyDirection();
  // Arabic is rendered natively by React; don't overwrite it with an old cached English baseline.
  if (activeLanguage === 'ar') {
    originals = new WeakMap<Text, string>();
    return;
  }
  // For English and other languages, restore the original English strings before translating.
  restoreOriginalText();
  translateVisibleText();
}

function install() {
  if (installed) return;
  installed = true;
  activeLanguage = localStorage.getItem(STORAGE_KEY) || activeLanguage;
  applyDirection();
  window.addEventListener('ipanic-language-changed', (event: Event) => {
    const language = (event as CustomEvent<{ language?: string }>).detail?.language;
    setLanguage(language || 'ar');
  });
  observer = new MutationObserver(() => translateVisibleText());
  observer.observe(document.body, { childList: true, subtree: true });
  const originalFetch = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (/\/api\/(v1\/analyze|ai\/analyze)$/.test(url) && init?.body && typeof init.body === 'string') {
      try {
        const payload = JSON.parse(init.body);
        payload.languageCode = activeLanguage;
        init = { ...init, body: JSON.stringify(payload) };
      } catch {}
    }
    return originalFetch(input, init);
  }) as typeof window.fetch;
  translateVisibleText();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
else install();
