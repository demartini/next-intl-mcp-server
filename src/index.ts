#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// index.ts — next-intl-mcp-server entry point
//
// Professional MCP server for next-intl (https://next-intl.dev) that exposes:
//
//  Tools:
//    · next_intl_internalize      — Transforms a component to use next-intl
//    · next_intl_sync_locales     — Detects missing/extra keys across locales
//    · next_intl_validate_icu     — Validates ICU syntax in a locale JSON file
//    · next_intl_scaffold         — Generates complete next-intl project setup
//
//  Resources:
//    · next-intl://guide/component-patterns
//    · next-intl://guide/icu-syntax
//    · next-intl://guide/setup
//
//  Prompts:
//    · review_i18n_completeness
//    · translate_messages
//    · audit_locale_file
// ─────────────────────────────────────────────────────────────────────────────

import process from "node:process";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  buildAuditPromptMessages,
  buildReviewPromptMessages,
  buildTranslatePromptMessages,
  PROMPTS,
} from "./prompts/review.js";
import {
  RESOURCE_COMPONENT_PATTERNS,
  RESOURCE_ICU_SYNTAX,
  RESOURCE_SETUP_GUIDE,
} from "./resources/docs.js";
import { internalize } from "./tools/internalize.js";
import { scaffold } from "./tools/scaffold.js";
import { syncLocales } from "./tools/sync-locales.js";
import { validateLocaleJson } from "./utils/icu-validator.js";
import { PACKAGE_NAME, PACKAGE_VERSION } from "./utils/package-info.js";

const [reviewPrompt, translatePrompt, auditPrompt] = PROMPTS;

if (!(reviewPrompt && translatePrompt && auditPrompt)) {
  throw new Error("Prompt definitions are incomplete.");
}

// ── Server instance ───────────────────────────────────────────────────────────

const server = new McpServer({
  name: PACKAGE_NAME,
  version: PACKAGE_VERSION,
});

// ═════════════════════════════════════════════════════════════════════════════
// TOOLS
// ═════════════════════════════════════════════════════════════════════════════

// ── Tool 1: next_intl_internalize ─────────────────────────────────────────────
server.registerTool(
  "next_intl_internalize",
  {
    title: "Internalize Component",
    description:
      "Analyzes a Next.js TSX component, detects its type (server/client/shared), extracts all " +
      "hardcoded strings, and returns the internationalized source code plus a ready-to-paste " +
      "message JSON for next-intl. Handles JSX text, accessibility attributes (alt, aria-label, " +
      "placeholder), and generateMetadata strings.",
    inputSchema: {
      source: z
        .string()
        .min(10)
        .describe(
          "The full TSX/TSX source code of the component to internationalize"
        ),
      componentName: z
        .string()
        .optional()
        .describe(
          "Override for the component name used as the next-intl namespace (e.g. 'HeroSection'). " +
            "Auto-detected from the source if omitted."
        ),
      targetLocales: z
        .array(z.string().min(2))
        .default(["en"])
        .describe(
          "Locale codes to include in the output message JSON (e.g. ['en', 'pt', 'es']). " +
            "Non-English locales receive placeholder values prefixed with [LOCALE]."
        ),
    },
    annotations: {
      readOnlyHint: true,
      openWorldHint: false,
    },
  },
  ({ source, componentName, targetLocales }) => {
    const result = internalize(source, componentName, targetLocales ?? ["en"]);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  }
);

// ── Tool 2: next_intl_sync_locales ────────────────────────────────────────────
server.registerTool(
  "next_intl_sync_locales",
  {
    title: "Sync Locale Files",
    description:
      "Compares multiple next-intl locale JSON files against a reference locale to detect missing " +
      "or extra keys. Returns a diff per locale and a suggested patch (minimal JSON with placeholder " +
      "values) for each locale that is out of sync.",
    inputSchema: {
      referenceLocale: z
        .string()
        .min(2)
        .describe("The locale code to use as the source of truth (e.g. 'en')"),
      locales: z
        .record(z.string(), z.string())
        .describe(
          "Map of locale code → raw JSON string. Must include the referenceLocale. " +
            'Example: { en: \'{"Home": {"title": "Hello"}}\', pt: \'{}\' }'
        ),
    },
    annotations: {
      readOnlyHint: true,
      openWorldHint: false,
    },
  },
  ({ referenceLocale, locales }) => {
    const result = syncLocales(referenceLocale, locales);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  }
);

// ── Tool 3: next_intl_validate_icu ────────────────────────────────────────────
server.registerTool(
  "next_intl_validate_icu",
  {
    title: "Validate ICU Messages",
    description:
      "Validates ICU message format syntax inside a next-intl locale JSON file. Checks for " +
      "unclosed braces, missing plural 'other' category, unclosed rich-text tags, and key naming " +
      "conventions. Returns errors, warnings, and a stats summary.",
    inputSchema: {
      content: z
        .string()
        .min(2)
        .describe(
          "Raw JSON string of the locale file to validate (e.g. contents of messages/pt.json)"
        ),
    },
    annotations: {
      readOnlyHint: true,
      openWorldHint: false,
    },
  },
  ({ content }) => {
    const result = validateLocaleJson(content);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  }
);

// ── Tool 4: next_intl_scaffold ────────────────────────────────────────────────
server.registerTool(
  "next_intl_scaffold",
  {
    title: "Scaffold next-intl Project",
    description:
      "Generates the complete next-intl configuration boilerplate for a Next.js App Router project. " +
      "Supports two routing modes:\n" +
      "  • 'locale-prefix' (default) — locale appears in the URL (/en/about). " +
      "Generates: routing.ts, navigation.ts, request.ts, proxy.ts (Next.js 16+), next.config.ts, app/[locale]/layout.tsx, and message JSON files.\n" +
      "  • 'none' — locale is NOT in the URL (SPA, admin panels, cookie/header/domain resolution). " +
      "Generates: request.ts, next.config.ts, app/layout.tsx, message JSON files, and optionally a switchLocale Server Action.",
    inputSchema: {
      locales: z
        .array(z.string().min(2))
        .min(1)
        .describe("All supported locale codes (e.g. ['en', 'pt', 'es'])"),
      defaultLocale: z
        .string()
        .min(2)
        .describe(
          "The default/fallback locale code (must be included in locales)"
        ),
      routing: z
        .enum(["locale-prefix", "none"])
        .default("locale-prefix")
        .describe(
          "'locale-prefix' — locale prefix in the URL, handled by proxy.ts (Next.js 16+). " +
            "'none' — no locale in the URL; locale resolved from cookie, Accept-Language header, or domain."
        ),
      localeSource: z
        .enum(["cookie", "header", "domain"])
        .default("cookie")
        .describe(
          "Only used when routing is 'none'. How the locale is resolved at runtime: " +
            "'cookie' — reads NEXT_LOCALE cookie (also generates a switchLocale Server Action); " +
            "'header' — reads Accept-Language request header; " +
            "'domain' — maps hostname to a locale (e.g. example.pt → 'pt')."
        ),
      srcDir: z
        .string()
        .default("src")
        .describe("Source directory of your Next.js project (default: 'src')"),
    },
    annotations: {
      readOnlyHint: true,
      openWorldHint: false,
    },
  },
  ({ locales, defaultLocale, routing, localeSource, srcDir }) => {
    const result = scaffold({
      locales,
      defaultLocale,
      routing: routing ?? "locale-prefix",
      localeSource: localeSource ?? "cookie",
      srcDir: srcDir ?? "src",
    });
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  }
);

// ═════════════════════════════════════════════════════════════════════════════
// RESOURCES
// ═════════════════════════════════════════════════════════════════════════════

server.registerResource(
  "component-patterns",
  RESOURCE_COMPONENT_PATTERNS.uri,
  {
    description: RESOURCE_COMPONENT_PATTERNS.description,
    mimeType: RESOURCE_COMPONENT_PATTERNS.mimeType,
  },
  async () => ({
    contents: [
      {
        uri: RESOURCE_COMPONENT_PATTERNS.uri,
        mimeType: RESOURCE_COMPONENT_PATTERNS.mimeType,
        text: RESOURCE_COMPONENT_PATTERNS.content,
      },
    ],
  })
);

server.registerResource(
  "icu-syntax",
  RESOURCE_ICU_SYNTAX.uri,
  {
    description: RESOURCE_ICU_SYNTAX.description,
    mimeType: RESOURCE_ICU_SYNTAX.mimeType,
  },
  async () => ({
    contents: [
      {
        uri: RESOURCE_ICU_SYNTAX.uri,
        mimeType: RESOURCE_ICU_SYNTAX.mimeType,
        text: RESOURCE_ICU_SYNTAX.content,
      },
    ],
  })
);

server.registerResource(
  "setup-guide",
  RESOURCE_SETUP_GUIDE.uri,
  {
    description: RESOURCE_SETUP_GUIDE.description,
    mimeType: RESOURCE_SETUP_GUIDE.mimeType,
  },
  async () => ({
    contents: [
      {
        uri: RESOURCE_SETUP_GUIDE.uri,
        mimeType: RESOURCE_SETUP_GUIDE.mimeType,
        text: RESOURCE_SETUP_GUIDE.content,
      },
    ],
  })
);

// ═════════════════════════════════════════════════════════════════════════════
// PROMPTS
// ═════════════════════════════════════════════════════════════════════════════

server.registerPrompt(
  "review_i18n_completeness",
  {
    title: reviewPrompt.title,
    description: reviewPrompt.description,
    argsSchema: {
      componentSource: z
        .string()
        .describe("The TSX source code of the component to review"),
      existingMessages: z
        .string()
        .optional()
        .describe(
          "Optional: existing messages JSON for this component's namespace"
        ),
    },
  },
  ({ componentSource, existingMessages }) => ({
    messages: buildReviewPromptMessages(componentSource, existingMessages),
  })
);

server.registerPrompt(
  "translate_messages",
  {
    title: translatePrompt.title,
    description: translatePrompt.description,
    argsSchema: {
      sourceJson: z
        .string()
        .describe("The source locale message JSON as a string"),
      sourceLocale: z.string().describe("Source locale code (e.g. 'en')"),
      targetLocales: z
        .string()
        .describe("Comma-separated target locale codes (e.g. 'pt,es,fr')"),
    },
  },
  ({ sourceJson, sourceLocale, targetLocales }) => ({
    messages: buildTranslatePromptMessages(
      sourceJson,
      sourceLocale,
      targetLocales.split(",").map((l) => l.trim())
    ),
  })
);

server.registerPrompt(
  "audit_locale_file",
  {
    title: auditPrompt.title,
    description: auditPrompt.description,
    argsSchema: {
      localeJson: z.string().describe("The locale JSON file content to audit"),
      locale: z
        .string()
        .describe("The locale code this file represents (e.g. 'pt-BR')"),
    },
  },
  ({ localeJson, locale }) => ({
    messages: buildAuditPromptMessages(localeJson, locale),
  })
);

// ═════════════════════════════════════════════════════════════════════════════
// START
// ═════════════════════════════════════════════════════════════════════════════

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // MCP servers communicate over stdio — do NOT write to stdout here.
  process.stderr.write("next-intl-mcp-server server running on stdio\n");
}

main().catch((err) => {
  process.stderr.write(`Fatal error: ${String(err)}\n`);
  process.exit(1);
});
