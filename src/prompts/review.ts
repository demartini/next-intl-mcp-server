// ─────────────────────────────────────────────────────────────────────────────
// prompts/review.ts
// MCP prompt templates for next-intl i18n review workflows.
// ─────────────────────────────────────────────────────────────────────────────

export const PROMPTS = [
  {
    name: "review_i18n_completeness",
    title: "Review i18n Completeness",
    description:
      "Reviews a Next.js component for internationalization completeness. Detects hardcoded strings, incorrect API usage, and missing accessibility text.",
    arguments: [
      {
        name: "componentSource",
        description: "The TSX source code of the component to review",
        required: true,
      },
      {
        name: "existingMessages",
        description:
          "Optional: the existing messages JSON for this component's namespace (JSON string)",
        required: false,
      },
    ],
  },
  {
    name: "translate_messages",
    title: "Translate Message JSON",
    description:
      "Translates a next-intl message JSON file from a source locale into one or more target locales, preserving ICU placeholders and rich-text tags.",
    arguments: [
      {
        name: "sourceJson",
        description: "The source locale message JSON (as a string)",
        required: true,
      },
      {
        name: "sourceLocale",
        description: "Source locale code (e.g. 'en')",
        required: true,
      },
      {
        name: "targetLocales",
        description: "Comma-separated target locale codes (e.g. 'pt,es,fr')",
        required: true,
      },
    ],
  },
  {
    name: "audit_locale_file",
    title: "Audit Locale File",
    description:
      "Performs a full audit of a locale JSON file: ICU syntax validation, key naming conventions, missing namespaces, and translation quality hints.",
    arguments: [
      {
        name: "localeJson",
        description: "The locale JSON file content to audit",
        required: true,
      },
      {
        name: "locale",
        description: "The locale code this file represents (e.g. 'pt-BR')",
        required: true,
      },
    ],
  },
];

// ── Prompt message builders ───────────────────────────────────────────────────

export function buildReviewPromptMessages(
  componentSource: string,
  existingMessages?: string
): Array<{ role: "user"; content: { type: "text"; text: string } }> {
  const existingSection = existingMessages
    ? `\n\n**Existing messages for this namespace:**\n\`\`\`json\n${existingMessages}\n\`\`\``
    : "";

  return [
    {
      role: "user",
      content: {
        type: "text",
        text: `You are an expert in next-intl internationalization for Next.js App Router.

Review the following component for i18n completeness:

\`\`\`tsx
${componentSource}
\`\`\`${existingSection}

Please check:
1. **Component type detection** — Is \`getTranslations\` (server) or \`useTranslations\` (client/shared) used correctly?
2. **Hardcoded strings** — List every hardcoded string that should be in the message catalog.
3. **Accessibility attributes** — Check \`alt\`, \`placeholder\`, \`aria-label\`, \`aria-description\`, \`title\`.
4. **Page metadata** — If \`generateMetadata\` is present, verify title and description are internationalized.
5. **Client component provider** — If this is a Client Component, verify \`NextIntlClientProvider\` is present or labels are received as props.
6. **Key naming** — Keys should be camelCase; no dots in the key name itself.
7. **ICU messages** — Highlight any string that needs interpolation, pluralization, or rich text.

Provide:
- A checklist of issues found (✅ / ❌)
- The internationalized component code
- The JSON message block to add to the locale file`,
      },
    },
  ];
}

export function buildTranslatePromptMessages(
  sourceJson: string,
  sourceLocale: string,
  targetLocales: string[]
): Array<{ role: "user"; content: { type: "text"; text: string } }> {
  return [
    {
      role: "user",
      content: {
        type: "text",
        text: `You are a professional translator with deep knowledge of ICU message format used by next-intl.

Translate the following ${sourceLocale} message JSON into: **${targetLocales.join(", ")}**.

Source (${sourceLocale}):
\`\`\`json
${sourceJson}
\`\`\`

**Rules:**
1. Preserve all ICU placeholders exactly: \`{name}\`, \`{count, plural, ...}\`, \`{role, select, ...}\`.
2. Preserve rich-text tags exactly: \`<link>...</link>\`.
3. Keep the same JSON structure and key names — only translate the values.
4. For plural forms, use the correct categories for the target language (e.g. Portuguese uses \`one\` and \`other\`).
5. Return one valid JSON object per target locale, clearly labeled.
6. Do not add or remove keys.`,
      },
    },
  ];
}

export function buildAuditPromptMessages(
  localeJson: string,
  locale: string
): Array<{ role: "user"; content: { type: "text"; text: string } }> {
  return [
    {
      role: "user",
      content: {
        type: "text",
        text: `You are a next-intl expert. Perform a full audit of this ${locale} locale file.

\`\`\`json
${localeJson}
\`\`\`

Audit checklist:
1. **ICU syntax** — All plurals have \`other\`, all braces are balanced, rich-text tags are closed.
2. **Key conventions** — Keys are camelCase, no dot in the leaf key name, namespace is PascalCase.
3. **Completeness** — Are there obvious strings that seem untranslated (e.g. still in English when locale ≠ en)?
4. **Interpolation** — Variables match expected naming conventions (\`{count}\`, \`{name}\`, etc.).
5. **Accessibility** — Are accessibility-related keys present for any visible UI components?
6. **Quality** — Flag any suspiciously short or generic values (e.g. "text", "label", "TODO").

Return a structured report with severity (error/warning/info) per finding.`,
      },
    },
  ];
}
