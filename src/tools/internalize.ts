// ─────────────────────────────────────────────────────────────────────────────
// tools/internalize.ts
// Analyzes a Next.js component and produces the internationalized version
// along with ready-to-paste message JSON for next-intl.
// ─────────────────────────────────────────────────────────────────────────────

import {
  analyzeComponent,
  type ExtractedString,
} from "../utils/component-analyzer.js";

// ── Module-level regex constants ──────────────────────────────────────────────

const USE_CLIENT_DIRECTIVE_PATTERN = /^['"]use client['"]\s*;?\n/m;
const ASYNC_COMPONENT_PATTERN =
  /(export\s+(?:default\s+)?async\s+function\s+\w+[^{]*\{)/;
const SYNC_COMPONENT_PATTERN =
  /((?:export\s+(?:default\s+)?)?function\s+[A-Z]\w*[^{]*\{|(?:const\s+[A-Z]\w*\s*=\s*(?:React\.)?)?(?:memo\()?(?:\(\)\s*=>|function[^{]*)\s*\{)/;

// ─────────────────────────────────────────────────────────────────────────────

export interface InternalizeResult {
  /** Detected component type */
  componentType: "server-async" | "client" | "shared";
  /** All detected hardcoded strings and their suggested keys */
  extractedStrings: ExtractedString[];
  /** Source code transformed to use next-intl */
  internationalizedSource: string;
  /** Ready-to-paste message JSON per requested locale */
  messageJson: Record<string, Record<string, Record<string, string>>>;
  /** Namespace derived from component name */
  namespace: string;
  /** next-intl API to use */
  translationApi: "getTranslations" | "useTranslations";
  /** Non-blocking guidance notes */
  warnings: string[];
}

// ── Source transformer ────────────────────────────────────────────────────────

function injectImport(
  source: string,
  api: "getTranslations" | "useTranslations"
): string {
  const importLine =
    api === "getTranslations"
      ? `import { getTranslations } from 'next-intl/server';`
      : `import { useTranslations } from 'next-intl';`;

  // Do not double-import — check both next-intl and next-intl/server
  const alreadyImported =
    source.includes("from 'next-intl'") ||
    source.includes('from "next-intl"') ||
    source.includes("from 'next-intl/server'") ||
    source.includes('from "next-intl/server"');
  if (alreadyImported) {
    return source;
  }

  // Insert after 'use client' if present, otherwise at the top of imports
  const useClientMatch = source.match(USE_CLIENT_DIRECTIVE_PATTERN);
  if (useClientMatch) {
    const idx = source.indexOf(useClientMatch[0]) + useClientMatch[0].length;
    return `${source.slice(0, idx) + importLine}\n${source.slice(idx)}`;
  }

  // Insert before first import or at top
  const firstImportIdx = source.indexOf("import ");
  if (firstImportIdx !== -1) {
    return (
      source.slice(0, firstImportIdx) +
      importLine +
      "\n" +
      source.slice(firstImportIdx)
    );
  }

  return `${importLine}\n${source}`;
}

function injectTranslationCall(
  source: string,
  namespace: string,
  api: "getTranslations" | "useTranslations"
): string {
  if (api === "getTranslations") {
    // Guard: skip if already translated
    if (source.includes("getTranslations(")) {
      return source;
    }
    return source.replace(
      ASYNC_COMPONENT_PATTERN,
      `$1\n  const t = await getTranslations('${namespace}');`
    );
  }

  // useTranslations — insert after opening brace of function body
  if (source.includes("useTranslations(")) {
    return source;
  }
  return source.replace(
    SYNC_COMPONENT_PATTERN,
    `$1\n  const t = useTranslations('${namespace}');`
  );
}

function replaceStrings(
  source: string,
  extractedStrings: ExtractedString[]
): string {
  let result = source;

  for (const {
    originalText,
    suggestedKey,
    context,
    attributeName,
  } of extractedStrings) {
    if (context === "jsx-text") {
      // Replace ">Some Text<" with ">{t('key')}<"
      result = result.replace(
        new RegExp(`>\\s*${escapeRegex(originalText)}\\s*<`, "g"),
        `>{t('${suggestedKey}')}<`
      );
    } else if (context === "attribute" || context === "aria") {
      // Replace attr="value" with attr={t('key')}
      if (attributeName) {
        result = result.replace(
          new RegExp(
            `(\\b${escapeRegex(attributeName)}=)["']${escapeRegex(originalText)}["']`,
            "g"
          ),
          `$1{t('${suggestedKey}')}`
        );
      }
    } else if (context === "metadata") {
      // title: "value" → title: t('key')
      const field = attributeName?.split(".").at(-1) ?? "title";
      result = result.replace(
        new RegExp(
          `(\\b${escapeRegex(field)}:\\s*)["']${escapeRegex(originalText)}["']`,
          "g"
        ),
        `$1t('${suggestedKey}')`
      );
    }
  }

  return result;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ── Message JSON builder ──────────────────────────────────────────────────────

function buildMessageJson(
  namespace: string,
  strings: ExtractedString[],
  locales: string[]
): Record<string, Record<string, Record<string, string>>> {
  const nsMessages = Object.fromEntries(
    strings.map(({ suggestedKey, originalText }) => [
      suggestedKey,
      originalText,
    ])
  );

  const result: Record<string, Record<string, Record<string, string>>> = {};
  for (const locale of locales) {
    result[locale] = {
      [namespace]:
        locale === "en"
          ? nsMessages
          : Object.fromEntries(
              Object.entries(nsMessages).map(([k, v]) => [
                k,
                `[${locale.toUpperCase()}] ${v}`,
              ])
            ),
    };
  }
  return result;
}

// ── Public API ────────────────────────────────────────────────────────────────

export function internalize(
  source: string,
  componentName?: string,
  targetLocales: string[] = ["en"]
): InternalizeResult {
  const analysis = analyzeComponent(source, componentName);
  const {
    componentType,
    translationApi,
    namespace,
    extractedStrings,
    warnings,
  } = analysis;

  // Build internalized source
  let transformed = source;
  transformed = injectImport(transformed, translationApi);
  transformed = injectTranslationCall(transformed, namespace, translationApi);
  if (extractedStrings.length > 0) {
    transformed = replaceStrings(transformed, extractedStrings);
  }

  const messageJson = buildMessageJson(
    namespace,
    extractedStrings,
    targetLocales
  );

  return {
    componentType,
    translationApi,
    namespace,
    extractedStrings,
    internationalizedSource: transformed,
    messageJson,
    warnings,
  };
}
