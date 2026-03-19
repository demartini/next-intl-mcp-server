// ─────────────────────────────────────────────────────────────────────────────
// utils/icu-validator.ts
// Validates ICU message format syntax in next-intl locale JSON files.
// Covers: plural, select, ordinal, nested tags, interpolation variables.
// ─────────────────────────────────────────────────────────────────────────────

export interface IcuValidationError {
  key: string;
  message: string;
  severity: "error" | "warning";
}

export interface IcuValidationResult {
  errors: IcuValidationError[];
  stats: {
    total: number;
    withInterpolation: number;
    withPlural: number;
    withSelect: number;
    withRichText: number;
  };
  valid: boolean;
}

// ── Brace-aware ICU block extractor ──────────────────────────────────────────
// A simple regex cannot handle nested braces like {count, plural, one {# item} other {# items}}.
// We walk the string character by character to find matching closing braces.

type IcuKind = "plural" | "select" | "selectordinal";

interface IcuBlock {
  body: string; // everything between the kind marker and the outer closing brace
  kind: IcuKind;
  varName: string;
}

const ICU_MARKER_PATTERN = /\{(\w+),\s*(plural|select(?:ordinal)?)\s*,/g;
const OPEN_RICH_TEXT_TAG_PATTERN = /<(\w+)>/g;
const KEY_WHITESPACE_PATTERN = /\s/;
const SIMPLE_INTERPOLATION_PATTERN = /\{\w+\}/;
const PLURAL_MESSAGE_PATTERN = /\{\w+,\s*plural/;
const SELECT_MESSAGE_PATTERN = /\{\w+,\s*select\b/;
const RICH_TEXT_MESSAGE_PATTERN = /<\w+>[^<]*<\/\w+>/;

function extractIcuBlocks(value: string): IcuBlock[] {
  const results: IcuBlock[] = [];
  let match = ICU_MARKER_PATTERN.exec(value);

  while (match !== null) {
    const start = match.index;
    let depth = 0;
    let i = start;

    while (i < value.length) {
      if (value[i] === "{") {
        depth++;
      } else if (value[i] === "}") {
        depth--;
        if (depth === 0) {
          break;
        }
      }
      i++;
    }

    const full = value.slice(start, i + 1);
    // Body is everything after "{varName, kind, " and before the outer "}"
    const headerLen = match[0].length;
    const body = full.slice(headerLen, full.length - 1);

    results.push({
      varName: match[1] as string,
      kind: match[2] as IcuKind,
      body,
    });
    match = ICU_MARKER_PATTERN.exec(value);
  }
  ICU_MARKER_PATTERN.lastIndex = 0;

  return results;
}

// ── Unclosed brace detection (brace-depth counter) ───────────────────────────

function hasUnclosedBrace(value: string): boolean {
  let depth = 0;
  for (const ch of value) {
    if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
    }
    if (depth < 0) {
      return true; // extra closing brace
    }
  }
  return depth !== 0;
}

// ── Category validators ───────────────────────────────────────────────────────

const CATEGORY_PATTERN = /(?:zero|one|two|few|many|other|=\d+)\s*\{/g;

function validatePluralOrOrdinalBody(
  key: string,
  body: string
): IcuValidationError[] {
  const errors: IcuValidationError[] = [];
  if (!body.includes("other")) {
    errors.push({
      key,
      message: `Plural/ordinal message is missing required "other" category.`,
      severity: "error",
    });
  }
  const categories = [...body.matchAll(CATEGORY_PATTERN)];
  if (categories.length === 0) {
    errors.push({
      key,
      message:
        "Plural/ordinal message has no recognizable categories (zero|one|two|few|many|other|=N).",
      severity: "error",
    });
  }
  return errors;
}

function validateSelectBody(key: string, body: string): IcuValidationError[] {
  const errors: IcuValidationError[] = [];
  if (!body.includes("other")) {
    errors.push({
      key,
      message: `Select message is missing required "other" category.`,
      severity: "error",
    });
  }
  return errors;
}

// ── Rich-text tag validator ───────────────────────────────────────────────────

function findUnclosedRichTextTags(value: string): string[] {
  const unclosed: string[] = [];
  let match = OPEN_RICH_TEXT_TAG_PATTERN.exec(value);

  while (match !== null) {
    const tag = match[1] as string;
    const closeTag = `</${tag}>`;
    if (!value.includes(closeTag)) {
      unclosed.push(`<${tag}>`);
    }
    match = OPEN_RICH_TEXT_TAG_PATTERN.exec(value);
  }
  OPEN_RICH_TEXT_TAG_PATTERN.lastIndex = 0;
  return unclosed;
}

// ── Per-message validator ─────────────────────────────────────────────────────

function validateMessage(key: string, value: string): IcuValidationError[] {
  const errors: IcuValidationError[] = [];

  if (hasUnclosedBrace(value)) {
    errors.push({
      key,
      message: "Unbalanced braces detected.",
      severity: "error",
    });
  }

  const unclosedTags = findUnclosedRichTextTags(value);
  if (unclosedTags.length > 0) {
    errors.push({
      key,
      message: `Unclosed rich-text tag(s): ${unclosedTags.join(", ")}.`,
      severity: "error",
    });
  }

  if (KEY_WHITESPACE_PATTERN.test(key)) {
    errors.push({
      key,
      message: "Key contains whitespace — use camelCase keys.",
      severity: "warning",
    });
  }

  for (const block of extractIcuBlocks(value)) {
    if (block.kind === "plural" || block.kind === "selectordinal") {
      errors.push(...validatePluralOrOrdinalBody(key, block.body));
    } else {
      errors.push(...validateSelectBody(key, block.body));
    }
  }

  return errors;
}

// ── Flat traversal ────────────────────────────────────────────────────────────

function flattenMessages(
  obj: Record<string, unknown>,
  prefix = ""
): Array<{ key: string; value: string }> {
  const results: Array<{ key: string; value: string }> = [];
  for (const [k, v] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") {
      results.push({ key: fullKey, value: v });
    } else if (v !== null && typeof v === "object") {
      results.push(...flattenMessages(v as Record<string, unknown>, fullKey));
    }
  }
  return results;
}

// ── Stats ─────────────────────────────────────────────────────────────────────

/**
 * Strips all ICU complex blocks ({var, plural/select/ordinal, ...}) from a
 * message value so the remainder contains only plain text and simple
 * {variable} interpolations. Used to avoid counting ICU category bodies
 * (e.g. {Admin}, {nothing}) as interpolations.
 */
function stripIcuBlocks(value: string): string {
  let result = value;
  let match = ICU_MARKER_PATTERN.exec(result);

  while (match !== null) {
    const start = match.index;
    let depth = 0;
    let i = start;
    while (i < result.length) {
      if (result[i] === "{") {
        depth++;
      } else if (result[i] === "}") {
        depth--;
        if (depth === 0) {
          break;
        }
      }
      i++;
    }
    // Replace the entire ICU block with a placeholder that won't match \{\w+\}
    result = `${result.slice(0, start)}[ICU]${result.slice(i + 1)}`;
    // Reset regex — string changed
    ICU_MARKER_PATTERN.lastIndex = 0;
    match = ICU_MARKER_PATTERN.exec(result);
  }
  ICU_MARKER_PATTERN.lastIndex = 0;
  return result;
}

function buildStats(entries: Array<{ key: string; value: string }>) {
  let withInterpolation = 0;
  let withPlural = 0;
  let withSelect = 0;
  let withRichText = 0;

  for (const { value } of entries) {
    // Strip complex ICU blocks before checking for simple interpolations so
    // category bodies like {Admin} or {nothing} are not counted.
    const stripped = stripIcuBlocks(value);
    if (SIMPLE_INTERPOLATION_PATTERN.test(stripped)) {
      withInterpolation++;
    }
    if (PLURAL_MESSAGE_PATTERN.test(value)) {
      withPlural++;
    }
    if (SELECT_MESSAGE_PATTERN.test(value)) {
      withSelect++;
    }
    if (RICH_TEXT_MESSAGE_PATTERN.test(value)) {
      withRichText++;
    }
  }

  return {
    total: entries.length,
    withInterpolation,
    withPlural,
    withSelect,
    withRichText,
  };
}

// ── Public API ────────────────────────────────────────────────────────────────

export function validateLocaleJson(jsonContent: string): IcuValidationResult {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(jsonContent) as Record<string, unknown>;
  } catch {
    return {
      valid: false,
      errors: [{ key: "(root)", message: "Invalid JSON.", severity: "error" }],
      stats: {
        total: 0,
        withInterpolation: 0,
        withPlural: 0,
        withSelect: 0,
        withRichText: 0,
      },
    };
  }

  const entries = flattenMessages(parsed);
  const errors: IcuValidationError[] = [];

  for (const { key, value } of entries) {
    errors.push(...validateMessage(key, value));
  }

  return {
    valid: errors.filter((e) => e.severity === "error").length === 0,
    errors,
    stats: buildStats(entries),
  };
}
