// ─────────────────────────────────────────────────────────────────────────────
// tools/sync-locales.ts
// Compares multiple locale JSON files and reports missing keys,
// extra keys, and structural inconsistencies relative to a reference locale.
// ─────────────────────────────────────────────────────────────────────────────

export interface LocaleDiff {
  extraKeys: string[];
  locale: string;
  missingKeys: string[];
  /** Suggested patch: minimal JSON with just the missing keys and placeholder values */
  suggestedPatch: Record<string, unknown>;
}

export interface SyncLocalesResult {
  diffs: LocaleDiff[];
  /** true if all locales are in perfect sync */
  inSync: boolean;
  referenceLocale: string;
  summary: string;
  /** Total unique keys in reference */
  totalKeys: number;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function flatKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...flatKeys(v as Record<string, unknown>, fullKey));
    } else {
      keys.push(fullKey);
    }
  }
  return keys;
}

function getNestedValue(
  obj: Record<string, unknown>,
  dotPath: string
): unknown {
  return dotPath.split(".").reduce<unknown>((acc, key) => {
    if (acc !== null && typeof acc === "object") {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

function setNestedValue(
  obj: Record<string, unknown>,
  dotPath: string,
  value: unknown
): Record<string, unknown> {
  const parts = dotPath.split(".");
  const result = { ...obj };
  let current: Record<string, unknown> = result;

  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i] as string;
    if (!current[part] || typeof current[part] !== "object") {
      current[part] = {};
    }
    current[part] = { ...(current[part] as Record<string, unknown>) };
    current = current[part] as Record<string, unknown>;
  }

  const lastPart = parts.at(-1) as string;
  current[lastPart] = value;
  return result;
}

// ── Public API ────────────────────────────────────────────────────────────────

export function syncLocales(
  referenceLocale: string,
  locales: Record<string, string> // locale → raw JSON string
): SyncLocalesResult {
  // Parse all locale files
  const parsed: Record<string, Record<string, unknown>> = {};
  const parseErrors: string[] = [];

  for (const [locale, content] of Object.entries(locales)) {
    try {
      parsed[locale] = JSON.parse(content) as Record<string, unknown>;
    } catch {
      parseErrors.push(`Locale "${locale}" contains invalid JSON.`);
    }
  }

  if (parseErrors.length > 0) {
    return {
      referenceLocale,
      totalKeys: 0,
      diffs: [],
      inSync: false,
      summary: parseErrors.join(" "),
    };
  }

  const refObj = parsed[referenceLocale];
  if (!refObj) {
    return {
      referenceLocale,
      totalKeys: 0,
      diffs: [],
      inSync: false,
      summary: `Reference locale "${referenceLocale}" not found in provided locales.`,
    };
  }

  const refKeys = new Set(flatKeys(refObj));
  const totalKeys = refKeys.size;
  const diffs: LocaleDiff[] = [];

  for (const [locale, obj] of Object.entries(parsed)) {
    if (locale === referenceLocale) {
      continue;
    }

    const localeKeys = new Set(flatKeys(obj));
    const missingKeys = [...refKeys].filter((k) => !localeKeys.has(k));
    const extraKeys = [...localeKeys].filter((k) => !refKeys.has(k));

    // Build suggested patch with reference values as placeholders
    let patch: Record<string, unknown> = {};
    for (const key of missingKeys) {
      const refValue = getNestedValue(refObj, key);
      const placeholder =
        typeof refValue === "string"
          ? `[TODO:${locale}] ${refValue}`
          : refValue;
      patch = setNestedValue(patch, key, placeholder);
    }

    diffs.push({ locale, missingKeys, extraKeys, suggestedPatch: patch });
  }

  const totalMissing = diffs.reduce((acc, d) => acc + d.missingKeys.length, 0);
  const totalExtra = diffs.reduce((acc, d) => acc + d.extraKeys.length, 0);
  const inSync = totalMissing === 0 && totalExtra === 0;

  const summary = inSync
    ? `All ${Object.keys(parsed).length} locales are in sync with ${totalKeys} keys.`
    : [
        `Found ${totalMissing} missing key(s) and ${totalExtra} extra key(s) across ${diffs.length} locale(s).`,
        totalMissing > 0 &&
          "Use suggestedPatch per locale to fill in missing translations.",
        totalExtra > 0 &&
          "Extra keys may indicate stale translations after a key rename/removal.",
      ]
        .filter(Boolean)
        .join(" ");

  return { referenceLocale, totalKeys, diffs, inSync, summary };
}
