import { fr } from './fr.js';
import { en } from './en.js';
import { es } from './es.js';

/**
 * Extensible language registry: add new language packs here in the future.
 */
export const SUPPORTED_LANGUAGES = [
  { code: 'fr', label: 'Français', dict: fr },
  { code: 'en', label: 'English', dict: en },
  { code: 'es', label: 'Español', dict: es }
];

const DICT_MAP = Object.fromEntries(SUPPORTED_LANGUAGES.map((l) => [l.code, l.dict]));

let currentSetting = 'auto';
let resolvedLang = detectDeviceLanguage();

/**
 * Detect the best matching supported language from the device/browser preferences.
 */
export function detectDeviceLanguage() {
  const candidates = Array.isArray(navigator.languages) && navigator.languages.length > 0
    ? navigator.languages
    : [navigator.language || 'en'];

  for (const raw of candidates) {
    const base = String(raw || '').toLowerCase().split('-')[0];
    if (DICT_MAP[base]) return base;
  }
  return 'en';
}

export function setLang(setting = 'auto') {
  const normalized = String(setting || 'auto').toLowerCase();
  if (normalized === 'auto' || !DICT_MAP[normalized]) {
    currentSetting = 'auto';
    resolvedLang = detectDeviceLanguage();
  } else {
    currentSetting = normalized;
    resolvedLang = normalized;
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = resolvedLang;
  }
  return resolvedLang;
}

export function getLang() {
  return resolvedLang;
}

export function getLangSetting() {
  return currentSetting;
}

/**
 * Translate a key with optional `{placeholder}` interpolation.
 */
export function t(key, vars = null) {
  const dict = DICT_MAP[resolvedLang] || DICT_MAP.en;
  let str = dict[key] ?? DICT_MAP.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v ?? ''));
    }
  }
  return str;
}
