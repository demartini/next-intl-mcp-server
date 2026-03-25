# next-intl-mcp-server — Reference Documentation

The server exposes:

- **Tools** — executable operations for transforming and validating i18n code and data
- **Resources** — static reference guides accessible at any time
- **Prompts** — structured workflows for multi-step i18n tasks

## Capabilities Summary

| Category  | Count | Description                                  |
| --------- | ----: | -------------------------------------------- |
| Tools     |     4 | End-to-end i18n workflow operations          |
| Resources |     3 | Reference guides for API and syntax          |
| Prompts   |     3 | Structured workflows for review and auditing |

## Tools

### `next_intl_internalize`

Transforms a Next.js TSX component into a fully internationalized version using `next-intl`.

#### Behavior

- Detects component type:
  - `server-async`
  - `client`
  - `shared`
- Extracts all hardcoded strings:
  - JSX text
  - Accessibility attributes (`alt`, `aria-*`)
  - `placeholder`, `title`
  - `generateMetadata`
- Injects the correct API:
  - `getTranslations` (server)
  - `useTranslations` (client)
- Replaces literals with `t('key')`
- Generates locale message JSON

#### Parameters

| Name            | Type       | Required | Description                        |
| --------------- | ---------- | -------- | ---------------------------------- |
| `source`        | `string`   | ✔︎        | Full TSX source code               |
| `componentName` | `string`   | —        | Optional namespace override        |
| `targetLocales` | `string[]` | —        | Output locales (default: `["en"]`) |

#### Response

| Field                     | Description                                      |
| ------------------------- | ------------------------------------------------ |
| `componentType`           | Detected component type                          |
| `translationApi`          | API used (`getTranslations` / `useTranslations`) |
| `namespace`               | Derived namespace                                |
| `extractedStrings`        | Extracted string metadata                        |
| `internationalizedSource` | Transformed component                            |
| `messageJson`             | Generated locale messages                        |
| `warnings`                | Non-blocking issues                              |

### `next_intl_sync_locales`

Compares locale JSON files against a reference locale to detect inconsistencies.

#### Behavior

- Flattens keys for comparison
- Detects:
  - Missing keys
  - Extra (stale) keys
- Generates a minimal patch for missing translations

#### Parameters

| Name              | Type                    | Required | Description                   |
| ----------------- | ----------------------- | -------- | ----------------------------- |
| `referenceLocale` | `string`                | ✔︎        | Source of truth (e.g. `"en"`) |
| `locales`         | `Record<string,string>` | ✔︎        | Map of locale → JSON string   |

#### Response

| Field             | Description                   |
| ----------------- | ----------------------------- |
| `referenceLocale` | Reference locale              |
| `totalKeys`       | Total keys in reference       |
| `inSync`          | Whether all locales match     |
| `diffs`           | Missing/extra keys per locale |
| `summary`         | Human-readable result         |

**Patch format:**
Missing keys are returned as:

```text
"[TODO:<locale>] original value"
```

### `next_intl_validate_icu`

Validates ICU message syntax for a locale file.

#### Behavior

Uses a brace-depth parser to support nested ICU structures.

#### Detects

- Unbalanced or unclosed braces
- Missing `other` in:

  - `plural`
  - `select`
- Unclosed rich-text tags
- Invalid key naming (e.g., whitespace)

#### Parameters

| Name      | Type     | Required | Description            |
| --------- | -------- | -------- | ---------------------- |
| `content` | `string` | ✔︎        | Raw locale JSON string |

#### Response

| Field    | Description                  |
| -------- | ---------------------------- |
| `valid`  | Boolean result               |
| `errors` | List of issues with severity |
| `stats`  | ICU usage metrics            |

### `next_intl_scaffold`

Generates a complete `next-intl` setup for a Next.js App Router project.

#### Parameters

| Name            | Type                               | Required | Default           |
| --------------- | ---------------------------------- | -------- | ----------------- |
| `locales`       | `string[]`                         | ✔︎        | —                 |
| `defaultLocale` | `string`                           | ✔︎        | —                 |
| `routing`       | `"locale-prefix" \| "none"`        | —        | `"locale-prefix"` |
| `localeSource`  | `"cookie" \| "header" \| "domain"` | —        | `"cookie"`        |
| `srcDir`        | `string`                           | —        | `"src"`           |

### Routing Modes

#### `locale-prefix` (default)

Locale is part of the URL (`/en/about`).

Generated files:

- `src/i18n/routing.ts`
- `src/i18n/navigation.ts`
- `src/i18n/request.ts`
- `proxy.ts` (Next.js 16+)
- `next.config.ts`
- `src/app/[locale]/layout.tsx`
- `messages/{locale}.json`

> For Next.js ≤15: rename `proxy.ts` to `middleware.ts`

#### `none`

Locale is not included in the URL (e.g., admin panels, SPAs).

Generated files:

- `src/i18n/request.ts`
- `next.config.ts`
- `src/app/layout.tsx`
- `messages/{locale}.json`
- `src/i18n/locale-switcher.ts` (cookie mode only)

Not generated:

- `routing.ts`
- `navigation.ts`
- `proxy.ts`
- `[locale]` segment

### Locale Resolution (`localeSource`)

| Option   | Behavior                                                   |
| -------- | ---------------------------------------------------------- |
| `cookie` | Uses `NEXT_LOCALE` cookie; includes Server Action switcher |
| `header` | Uses `Accept-Language` header                              |
| `domain` | Maps hostname to locale                                    |

## Resources

Reference materials available to MCP clients:

| URI                                    | Description                     |
| -------------------------------------- | ------------------------------- |
| `next-intl://guide/component-patterns` | API usage by component type     |
| `next-intl://guide/icu-syntax`         | ICU message syntax reference    |
| `next-intl://guide/setup`              | Project setup and routing modes |

## Prompts

Structured workflows for complex operations.

### `review_i18n_completeness`

Analyzes a component for i18n readiness.

#### Inputs

- `componentSource` (required)
- `existingMessages` (optional)

#### Output

- Missing strings
- API correctness
- Provider validation
- Internationalized code
- Message JSON

### `translate_messages`

Generates translation instructions preserving ICU syntax.

#### Inputs

- `sourceJson`
- `sourceLocale`
- `targetLocales`

#### Guarantees

- Keys remain unchanged
- ICU placeholders preserved
- Rich-text tags preserved
- Correct pluralization per locale

### `audit_locale_file`

Performs a full audit of a locale file.

#### Inputs

- `localeJson`
- `locale`

#### Output

- ICU validation
- Key consistency checks
- Untranslated string detection
- Structured severity report

## Example Usage

```txt
Use next_intl_internalize with targetLocales ["en","pt"]:

export default async function HeroSection() {
  return (
    <section>
      <h1>Welcome</h1>
      <button aria-label="Start">Get started</button>
    </section>
  );
}
```

```txt
Use next_intl_sync_locales with referenceLocale "en":
{ "en": <messages/en.json>, "pt": <messages/pt.json> }
```

```txt
Use next_intl_validate_icu with content of messages/pt.json
```

```txt
Scaffold project: locales ["en","pt"], defaultLocale "en", routing "none"
```
