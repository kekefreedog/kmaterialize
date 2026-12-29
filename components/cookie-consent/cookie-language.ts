/**
 * Cookie consent translations
 *
 * Resolve built-in and application copy without inspecting the browser locale.
 * @package kmaterialize
 * @author kekefreedog <kevin.zarshenas@gmail.com>
 * @copyright 2026 Kévin Zarshenas
 */

/**
 * Dependances
 */
import type { CookieConsentLabels, CookieConsentOptions, CookieTranslation } from './cookie-consent';

/** Complete English defaults, including the accessible language selector label. */
const english: Required<CookieConsentLabels> = {
  title: 'Cookie preferences',
  description: 'Essential cookies keep this site working. Choose which optional cookies to allow. You can change your choices at any time.',
  policy: 'Privacy policy',
  essential: 'Essential',
  alwaysOn: 'Always on',
  reject: 'Reject all',
  accept: 'Accept all',
  save: 'Save choices',
  close: 'Close without saving',
  language: 'Language'
};

/** Framework-owned copy only. Applications describe their own purposes. */
const builtIn: Record<string, CookieTranslation> = {
  en: { name: 'English', labels: english },
  fr: {
    name: 'Français',
    labels: {
      title: 'Préférences de cookies',
      description: 'Les cookies essentiels assurent le fonctionnement du site. Choisissez les cookies facultatifs à autoriser. Vous pouvez modifier vos choix à tout moment.',
      policy: 'Politique de confidentialité',
      essential: 'Essentiels',
      alwaysOn: 'Toujours actifs',
      reject: 'Tout refuser',
      accept: 'Tout accepter',
      save: 'Enregistrer mes choix',
      close: 'Fermer sans enregistrer',
      language: 'Langue'
    }
  }
};

/**
 * Normalize regional language tags from routers and translation providers.
 * @param tag Application language code
 * @returns {string} Normalized lookup key
 */
function normalize(tag: string): string {
  // Treat case and region separators consistently
  const result = tag.trim().replace(/_/g, '-').toLowerCase();

  // Return the lookup key
  return result;
}

/**
 * Resolve a language without changing consent or the configured category IDs.
 * @param options Application translations and optional purpose definitions
 * @param requested Preferred language
 * @returns {CookieCopy} Localized labels and purpose text
 */
export function resolveCookieCopy(options: CookieConsentOptions, requested: string): CookieCopy {
  // Resolve the most specific available language first
  const language = normalize(requested);

  // Allow a framework to choose its own secondary language
  const fallback = normalize(options.fallbackLanguage ?? 'en');

  // Index application translations by normalized language
  const custom = new Map(
    Object.entries(options.translations ?? {}).map(([tag, value]) => [normalize(tag), value])
  );

  // Include all named languages in the optional picker
  const names = new Map<string, string>();

  // Use native language names where supplied
  for (const tag of new Set([...Object.keys(builtIn), ...custom.keys()])) {
    // Preserve the registered tag for unnamed translations
    names.set(tag, custom.get(tag)?.name ?? builtIn[tag]?.name ?? tag);
  }

  // Match a regional variant before its base language
  const preferred = [language, language.split('-')[0]];

  // Keep the English first visit independent of other configured languages
  const candidates = language.split('-')[0] === 'en'
    ? preferred
    : [...preferred, fallback, fallback.split('-')[0], 'en'];

  // Resolve less specific translations before more specific overrides
  const chain = [...new Set(candidates)].filter((tag) => names.has(tag)).reverse();

  // Prepare independent text for each configured purpose
  const result: CookieCopy = {
    language: chain[chain.length - 1],
    fallback: !preferred.some((tag) => names.has(tag)),
    names,
    labels: { ...english },
    categories: options.categories.map((category) => ({ ...category }))
  };

  // Merge each level without losing untranslated fields
  for (const tag of chain) {
    // Look up the site's language-specific overrides
    const translation = custom.get(tag);

    // Combine library and application labels
    Object.assign(result.labels, builtIn[tag]?.labels, translation?.labels);

    // Match translated purposes by stable ID, regardless of order
    for (const category of result.categories) {
      // Read only display text from the translation
      const copy = translation?.categories?.[category.id];

      // Preserve the default name when a translation is incomplete
      category.label = copy?.label ?? category.label;

      // Preserve the explanation when only a name is translated
      category.description = copy?.description ?? category.description;
    }
  }

  // Keep existing explicit overrides independent of the selected language
  Object.assign(result.labels, options.labels);

  // Return the resolved presentation
  return result;
}

/** Internal dialog presentation, independent of stored preferences. */
export interface CookieCopy {
  language: string;
  fallback: boolean;
  names: Map<string, string>;
  labels: Required<CookieConsentLabels>;
  categories: CookieConsentOptions['categories'];
}
