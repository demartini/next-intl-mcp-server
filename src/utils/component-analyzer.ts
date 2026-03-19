// ─────────────────────────────────────────────────────────────────────────────
// utils/component-analyzer.ts
// Responsible for detecting component type and extracting hardcoded strings
// from Next.js TSX source code without requiring a full AST parser.
// ─────────────────────────────────────────────────────────────────────────────

export type ComponentType = "server-async" | "client" | "shared";
export type TranslationApi = "getTranslations" | "useTranslations";

export interface ExtractedString {
  /** Attribute name if context === "attribute" | "aria" */
  attributeName?: string;
  /** Where the string was found */
  context: "jsx-text" | "attribute" | "aria" | "metadata";
  /** The raw text as it appears in source */
  originalText: string;
  /** Suggested camelCase message key */
  suggestedKey: string;
}

export interface ComponentAnalysis {
  componentType: ComponentType;
  extractedStrings: ExtractedString[];
  /** Inferred or provided component name — used as namespace */
  namespace: string;
  translationApi: TranslationApi;
  warnings: string[];
}

const NON_WORD_TEXT_PATTERN = /[^\w\s]/g;
const WHITESPACE_SPLIT_PATTERN = /\s+/;
const JSX_EXPRESSION_PATTERN = /^\{/;
const WHITESPACE_ONLY_PATTERN = /^\s*$/;
const URL_PATTERN = /^https?:\/\//;
const PATH_LIKE_PATTERN = /^\/[\w/-]+$/;
const SHORT_CODE_PATTERN = /^[a-z][a-zA-Z0-9]*$/;
const NUMERIC_ONLY_PATTERN = /^\d+$/;
const IDENTIFIER_PATTERN = /^[a-z][a-z0-9-_]+$/;
const SPACE_PATTERN = / /;
const SCREAMING_SNAKE_PATTERN = /^[A-Z][A-Z0-9_]+$/;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{3,8}$/;
const USE_CLIENT_PATTERN = /^\s*['"]use client['"]\s*;?$/m;
const ASYNC_DEFAULT_EXPORT_PATTERN = /export\s+default\s+async\s+function\b/;
const ASYNC_NAMED_EXPORT_PATTERN = /export\s+async\s+function\s+\w+/;
const ASYNC_COMPONENT_NAME_PATTERN = /async\s+function\s+[A-Z]/;
const DEFAULT_EXPORT_PATTERN = /export\s+default/;
const INTERACTIVITY_SIGNAL_PATTERN =
  /\buseState\b|\buseEffect\b|\buseRef\b|\bonClick\b|\bonChange\b|\bonSubmit\b/;
const FUNCTION_NAMESPACE_PATTERN =
  /export\s+(?:default\s+)?(?:async\s+)?function\s+([A-Z][a-zA-Z0-9]*)/;
const CONST_NAMESPACE_PATTERN =
  /(?:export\s+(?:default\s+)?)?const\s+([A-Z][a-zA-Z0-9]*)\s*=/;
const JSX_TEXT_PATTERN = />([^<>{}\n]+)</g;

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Converts arbitrary text to a camelCase message key (max 40 chars). */
export function textToKey(text: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(NON_WORD_TEXT_PATTERN, " ") // remove punctuation
    .trim()
    .split(WHITESPACE_SPLIT_PATTERN)
    .filter(Boolean)
    .slice(0, 5) // max 5 words
    .map((w, i) => (i === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join("");
  return cleaned || "text";
}

/** De-duplicates extracted strings, keeping the first occurrence. */
function dedup(strings: ExtractedString[]): ExtractedString[] {
  const seen = new Set<string>();
  return strings.filter(({ originalText }) => {
    if (seen.has(originalText)) {
      return false;
    }
    seen.add(originalText);
    return true;
  });
}

/** Returns true for strings that are clearly not user-visible. */
function isNoise(text: string): boolean {
  if (text.length < 2) {
    return true;
  }
  if (JSX_EXPRESSION_PATTERN.test(text)) {
    return true; // JSX expression
  }
  if (WHITESPACE_ONLY_PATTERN.test(text)) {
    return true; // whitespace only
  }
  if (URL_PATTERN.test(text)) {
    return true; // URL
  }
  if (PATH_LIKE_PATTERN.test(text)) {
    return true; // path-like (/about, /api/data)
  }
  if (SHORT_CODE_PATTERN.test(text) && text.length < 4) {
    return true; // short code (px, lg, md)
  }
  if (NUMERIC_ONLY_PATTERN.test(text)) {
    return true; // numeric only
  }
  if (
    IDENTIFIER_PATTERN.test(text) &&
    !SPACE_PATTERN.test(text) &&
    text.length < 20
  ) {
    return true; // kebab/snake identifiers
  }
  if (SCREAMING_SNAKE_PATTERN.test(text)) {
    return true; // SCREAMING_SNAKE constants
  }
  if (HEX_COLOR_PATTERN.test(text)) {
    return true; // hex color
  }
  return false;
}

// ── Detectors ─────────────────────────────────────────────────────────────────

function detectComponentType(source: string): {
  type: ComponentType;
  api: TranslationApi;
} {
  const hasUseClient = USE_CLIENT_PATTERN.test(source);
  if (hasUseClient) {
    return { type: "client", api: "useTranslations" };
  }

  // Async default export
  const hasAsyncExport =
    ASYNC_DEFAULT_EXPORT_PATTERN.test(source) ||
    ASYNC_NAMED_EXPORT_PATTERN.test(source) ||
    (ASYNC_COMPONENT_NAME_PATTERN.test(source) &&
      DEFAULT_EXPORT_PATTERN.test(source));

  // Interactivity signals
  const hasInteractivity = INTERACTIVITY_SIGNAL_PATTERN.test(source);

  if (hasAsyncExport) {
    return { type: "server-async", api: "getTranslations" };
  }

  if (hasInteractivity) {
    return { type: "client", api: "useTranslations" };
  }

  return { type: "shared", api: "useTranslations" };
}

function inferNamespace(source: string, override?: string): string {
  if (override) {
    return override;
  }
  // Named export: export default function FooBar
  const named = source.match(FUNCTION_NAMESPACE_PATTERN);
  if (named?.[1]) {
    return named[1];
  }
  // Arrow: const FooBar = () =>
  const arrow = source.match(CONST_NAMESPACE_PATTERN);
  if (arrow?.[1]) {
    return arrow[1];
  }
  return "Component";
}

// ── String extraction ─────────────────────────────────────────────────────────

function extractJsxText(source: string): ExtractedString[] {
  const results: ExtractedString[] = [];
  // Match content between JSX closing > and opening < — skip expressions and empties
  let match = JSX_TEXT_PATTERN.exec(source);
  while (match !== null) {
    const raw = match[1]?.trim() ?? "";
    if (!isNoise(raw)) {
      results.push({
        originalText: raw,
        suggestedKey: textToKey(raw),
        context: "jsx-text",
      });
    }
    match = JSX_TEXT_PATTERN.exec(source);
  }
  JSX_TEXT_PATTERN.lastIndex = 0;
  return results;
}

function extractAttributes(source: string): ExtractedString[] {
  const results: ExtractedString[] = [];

  // Standard presentational attributes
  // "value" intentionally excluded — too broad (data IDs, option keys, submit values)
  // "label" intentionally excluded — \blabel= matches inside aria-label, causing
  // false dedup against the aria loop. aria-label is handled separately below.
  const presentational = ["title", "alt", "placeholder"];
  for (const attr of presentational) {
    const re = new RegExp(`\\b${attr}=["']([^"']+)["']`, "g");
    let match = re.exec(source);
    while (match !== null) {
      const raw = match[1]?.trim() ?? "";
      if (!isNoise(raw)) {
        results.push({
          originalText: raw,
          suggestedKey: textToKey(raw),
          context: "attribute",
          attributeName: attr,
        });
      }
      match = re.exec(source);
    }
  }

  // ARIA attributes
  const aria = ["aria-label", "aria-description", "aria-placeholder"];
  for (const attr of aria) {
    const re = new RegExp(`\\b${attr}=["']([^"']+)["']`, "g");
    let match = re.exec(source);
    while (match !== null) {
      const raw = match[1]?.trim() ?? "";
      if (!isNoise(raw)) {
        results.push({
          originalText: raw,
          suggestedKey: textToKey(raw),
          context: "aria",
          attributeName: attr,
        });
      }
      match = re.exec(source);
    }
  }

  return results;
}

function extractMetadataStrings(source: string): ExtractedString[] {
  const results: ExtractedString[] = [];
  // title/description inside generateMetadata or metadata object
  const metaFields = [
    "title",
    "description",
    "openGraph.title",
    "openGraph.description",
  ];
  for (const field of metaFields) {
    const key = field.split(".").at(-1) ?? field;
    const re = new RegExp(`${key}:\\s*["']([^"']+)["']`, "g");
    let match = re.exec(source);
    while (match !== null) {
      const raw = match[1]?.trim() ?? "";
      if (!isNoise(raw)) {
        results.push({
          originalText: raw,
          suggestedKey: `metadata.${textToKey(raw)}`,
          context: "metadata",
          attributeName: field,
        });
      }
      match = re.exec(source);
    }
  }
  return results;
}

// ── Ensure unique keys ────────────────────────────────────────────────────────

function ensureUniqueKeys(strings: ExtractedString[]): ExtractedString[] {
  const keyCounts = new Map<string, number>();
  return strings.map((s) => {
    const count = (keyCounts.get(s.suggestedKey) ?? 0) + 1;
    keyCounts.set(s.suggestedKey, count);
    return {
      ...s,
      suggestedKey: count > 1 ? `${s.suggestedKey}${count}` : s.suggestedKey,
    };
  });
}

// ── Public API ────────────────────────────────────────────────────────────────

export function analyzeComponent(
  source: string,
  nameOverride?: string
): ComponentAnalysis {
  const { type, api } = detectComponentType(source);
  const namespace = inferNamespace(source, nameOverride);
  const warnings: string[] = [];

  const rawStrings = dedup([
    ...extractJsxText(source),
    ...extractAttributes(source),
    ...extractMetadataStrings(source),
  ]);

  const extractedStrings = ensureUniqueKeys(rawStrings);

  // Produce warnings
  if (type === "client") {
    const hasProvider =
      source.includes("NextIntlClientProvider") ||
      source.includes("useTranslations");
    if (!hasProvider) {
      warnings.push(
        "Client Component: ensure a <NextIntlClientProvider> wraps this component, " +
          "or prefer passing translated labels as props from a Server Component parent."
      );
    }
  }

  if (extractedStrings.length === 0) {
    warnings.push(
      "No hardcoded strings were detected. The component may already be internationalized, or strings may use dynamic expressions that require manual review."
    );
  }

  return {
    componentType: type,
    translationApi: api,
    namespace,
    extractedStrings,
    warnings,
  };
}
