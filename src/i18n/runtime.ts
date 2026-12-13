import { SUPPORTED_LANGUAGES, RTL_LANGUAGES } from './languages';

type TranslationResponse = { translations?: string[] };
const STORAGE_KEY = 'ipaniclab.language';
const CACHE_PREFIX = 'ipaniclab.translation.';
const originals = new WeakMap<Text, string>();
let activeLanguage = localStorage.getItem(STORAGE_KEY) || 'ar';
let pending = false;
let observer: MutationObserver | null = null;

const labels = SUPPORTED_LANGUAGES as readonly { code: string; name: string }[];
const displayNames = (() => { try { return new Intl.DisplayNames([activeLanguage], { type: 'language' }); } catch { return null; } })();

function applyDirection() {
  document.documentElement.lang = activeLanguage;
  document.documentElement.dir = RTL_LANGUAGES.has(activeLanguage) ? 'rtl' : 'ltr';
}

function makePicker() {
  if (document.getElementById('ipanic-language-picker')) return;
  const wrap = document.createElement('label');
  wrap.id = 'ipanic-language-picker';
  wrap.style.cssText = 'position:fixed;z-index:99999;top:14px;right:14px;display:flex;align-items:center;gap:7px;padding:7px 10px;background:#0f172a;color:#fff;border:1px solid #334155;border-radius:12px;box-shadow:0 8px 30px #0002;font:600 12px system-ui';
  const icon = document.createElement('span');
  icon.textContent = '🌐';
  const select = document.createElement('select');
  select.setAttribute('aria-label','Choose language');
  select.style.cssText = 'max-width:190px;background:#0f172a;color:#fff;border:0;outline:0;font:600 12px system-ui';
  for (const item of labels) {
    const option = document.createElement('option');
    option.value = item.code;
    let native = item.name;
    try { native = new Intl.DisplayNames([item.code], { type: 'language' }).of(item.code) || native; } catch {}
    option.textContent = native + ' · ' + item.code.toUpperCase();
    select.appendChild(option);
  }
  select.value = activeLanguage;
  select.addEventListener('change', () => {
    activeLanguage = select.value;
    localStorage.setItem(STORAGE_KEY, activeLanguage);
    applyDirection();
    restoreOriginalText();
    translateVisibleText();
    window.dispatchEvent(new CustomEvent('ipanic-language-changed', { detail: { language: activeLanguage } }));
  });
  wrap.append(icon, select);
  document.body.appendChild(wrap);
}

function restoreOriginalText() {
  document.querySelectorAll('body *').forEach((element) => {
    if (element.id === 'ipanic-language-picker') return;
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
      if (!parent || parent.closest('#ipanic-language-picker,script,style,textarea,pre,code,svg,[data-no-translate]')) return NodeFilter.FILTER_REJECT;
      const value = node.textContent?.trim() || '';
      if (!value || !/[A-Za-zÀ-ž]/.test(value) || value.length < 2) return NodeFilter.FILTER_REJECT;
      if (/^[\d\W_]+$/.test(value)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  return nodes;
}

async function translateBatch(nodes: Text[]) {
  if (activeLanguage === 'en') return;
  const source = nodes.map((node) => {
    if (!originals.has(node)) originals.set(node, node.textContent || '');
    return originals.get(node) || '';
  });
  const cacheKey = CACHE_PREFIX + activeLanguage;
  let cache: Record<string,string> = {};
  try { cache = JSON.parse(localStorage.getItem(cacheKey) || '{}'); } catch {}
  const missing = source.filter((value) => value && !cache[value]);
  if (missing.length) {
    for (let start = 0; start < missing.length; start += 24) {
      const chunk = missing.slice(start, start + 24);
      try {
        const response = await fetch('/api/i18n/translate', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({ languageCode: activeLanguage, texts: chunk })
        });
        if (!response.ok) continue;
        const data = await response.json() as TranslationResponse;
        (data.translations || []).forEach((translated,index) => { if (translated) cache[chunk[index]] = translated; });
      } catch {}
    }
    try { localStorage.setItem(cacheKey, JSON.stringify(cache)); } catch {}
  }
  nodes.forEach((node,index) => {
    const original = source[index];
    if (original && cache[original]) node.textContent = cache[original];
  });
}

function translateVisibleText() {
  if (pending || activeLanguage === 'en') return;
  pending = true;
  requestAnimationFrame(async () => {
    const nodes = collectTextNodes();
    for (let i = 0; i < nodes.length; i += 24) await translateBatch(nodes.slice(i, i + 24));
    pending = false;
  });
}

function install() {
  applyDirection();
  makePicker();
  translateVisibleText();
  observer = new MutationObserver(() => {
    if (activeLanguage !== 'en') translateVisibleText();
  });
  observer.observe(document.body, { childList:true, subtree:true, characterData:true });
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
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once:true });
else install();
