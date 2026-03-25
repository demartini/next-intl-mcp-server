<div align="center">
  <img align="center" src=".github/media/logo.png?raw=true" alt="Logo" width="200">
</div>

<h1 align="center">next-intl-mcp-server</h1>

<p align="center">MCP server for next-intl — i18n tooling for Next.js App Router.</p>

<div align="center">

[![Contributors][contributors-shield]][contributors-url]
[![Forks][forks-shield]][forks-url]
[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![License][license-shield]][license-url]

</div>

## Table of Contents <!-- omit in toc -->

- [About](#about)
- [Features](#features)
- [Tools](#tools)
  - [`next_intl_internalize`](#next_intl_internalize)
  - [`next_intl_sync_locales`](#next_intl_sync_locales)
  - [`next_intl_validate_icu`](#next_intl_validate_icu)
  - [`next_intl_scaffold`](#next_intl_scaffold)
- [Resources](#resources)
- [Prompts](#prompts)
  - [`review_i18n_completeness`](#review_i18n_completeness)
  - [`translate_messages`](#translate_messages)
  - [`audit_locale_file`](#audit_locale_file)
- [Configuration](#configuration)
  - [Claude Code](#claude-code)
  - [Cursor](#cursor)
  - [VS Code](#vs-code)
  - [Codex](#codex)
- [Contributing](#contributing)
- [Changelog](#changelog)
- [License](#license)

## About

`next-intl-mcp-server` provides MCP-compatible AI clients with deep, deterministic knowledge of [next-intl](https://next-intl.dev) — the leading i18n library for the Next.js App Router.

Instead of relying on boilerplate or expecting the AI to infer the correct API usage, this server offers purpose-built tools to transform components, detect inconsistencies across locale files, validate ICU syntax, and scaffold complete project setups — with or without URL-based routing.

<p align="right">(<a href="#top">back to top</a>)</p>

## Features

- 🔄 Transform any component to use `next-intl` with a single call
- 🌍 Detect missing or outdated translation keys across locale files
- ✅ Validate ICU message syntax before deployment
- 🏗️ Scaffold a complete project setup for both routing modes
- 📚 Built-in reference guides for components, ICU syntax, and setup
- 🤖 Structured prompt templates for review, translation, and auditing workflows
- 🔒 Fully local execution — runs over stdio with no network calls
- ⚡ No installation required — works instantly via `npx`

<p align="right">(<a href="#top">back to top</a>)</p>

## Tools

### `next_intl_internalize`

Transforms a Next.js TSX component into a fully internationalized version. It detects the component type (`server-async`, `client`, or `shared`), extracts all hardcoded strings (including JSX content, accessibility attributes, and metadata), injects the appropriate API (`getTranslations` or `useTranslations`), and returns both the transformed source code and ready-to-use message JSON for each target locale.

```txt
Use next_intl_internalize on this component with targetLocales ["en", "pt"]:

export default async function HeroSection() {
  return (
    <section>
      <h1>Welcome to our platform</h1>
      <button aria-label="Start for free">Get started</button>
    </section>
  );
}
```

### `next_intl_sync_locales`

Compares multiple locale JSON files against a reference locale and reports missing keys, extra or stale entries, and a suggested patch for each locale. The patch is a minimal JSON structure containing `[TODO:locale]` placeholders, ready to merge.

```txt
Use next_intl_sync_locales with referenceLocale "en" and these locales:
{
  "en": "<contents of messages/en.json>",
  "pt": "<contents of messages/pt.json>"
}
```

### `next_intl_validate_icu`

Validates ICU message syntax across a locale file using a brace-depth parser. It detects unbalanced braces, missing required `other` categories in `plural` or `select` blocks, unclosed rich-text tags, and invalid key naming.

```txt
Use next_intl_validate_icu with the content of my messages/pt.json before I deploy.
```

### `next_intl_scaffold`

Generates a complete `next-intl` boilerplate for a Next.js App Router project. Supports two routing modes:

- **`locale-prefix`** — locale included in the URL (`/en/about`). Generates `routing.ts`, `navigation.ts`, `request.ts`, `proxy.ts`, `next.config.ts`, `app/[locale]/layout.tsx`, and starter message catalogs.
- **`none`** — no locale in the URL, ideal for admin panels and SPAs. Resolves locale via `cookie`, `header`, or `domain`, and optionally includes a `switchLocale` Server Action.

```txt
Scaffold a next-intl project with locales ["en", "pt", "es"],
defaultLocale "en", routing "none", localeSource "cookie".
```

<p align="right">(<a href="#top">back to top</a>)</p>

## Resources

Built-in reference guides available to your AI client at any time — no additional prompting required.

| URI                                    | Description                                                                        |
| -------------------------------------- | ---------------------------------------------------------------------------------- |
| `next-intl://guide/component-patterns` | API selection guide, component examples, and common pitfalls                       |
| `next-intl://guide/icu-syntax`         | Full ICU reference: interpolation, plural, select, ordinal, date/number, rich text |
| `next-intl://guide/setup`              | Setup guide with file structure and routing mode comparison                        |

## Prompts

Structured prompt templates designed to guide multi-step workflows.

### `review_i18n_completeness`

Generates a structured review for a component. It identifies hardcoded strings, verifies correct API usage, checks for missing `NextIntlClientProvider`, and returns a checklist alongside internationalized code and message JSON.

```txt
Review this component for i18n completeness.
```

### `translate_messages`

Creates a translation prompt that preserves ICU syntax. It translates only values, keeps keys intact, preserves placeholders (`{name}`, `{count, plural, …}`) and rich-text tags (`<link>…</link>`), and applies correct pluralization rules per language.

```txt
Translate messages/en.json to "pt,es,fr" preserving all ICU placeholders.
```

### `audit_locale_file`

Builds a complete audit prompt for a locale file. It checks ICU syntax, validates key naming conventions, detects untranslated values, and flags suspicious placeholders — returning a structured report with severity levels.

```txt
Audit messages/pt-BR.json and report all issues with severity.
```

## Configuration

You can use any MCP client to interact with the next-intl MCP server. Below are setup instructions for the most popular clients.

### Claude Code

Add to your project's `.mcp.json` for team-wide sharing:

```json
{
  "mcpServers": {
    "next-intl": {
      "command": "npx",
      "args": ["-y", "next-intl-mcp-server"]
    }
  }
}
```

Or add globally via CLI:

```bash
claude mcp add next-intl -- npx -y next-intl-mcp-server
```

Verify with `claude mcp list`.

See the [Claude Code MCP documentation](https://code.claude.com/docs/en/mcp) for more details.

### Cursor

Add to `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "next-intl": {
      "command": "npx",
      "args": ["-y", "next-intl-mcp-server"]
    }
  }
}
```

Enable the server in Cursor Settings. A green indicator confirms activation.

See the [Cursor MCP documentation](https://docs.cursor.com/context/mcp) for more details.

### VS Code

Add to `.vscode/mcp.json`:

```json
{
  "servers": {
    "next-intl": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "next-intl-mcp-server"]
    }
  }
}
```

Open the file and click **Start** next to the server entry.

See the [VS Code MCP documentation](https://code.visualstudio.com/docs/copilot/chat/mcp-servers) for more details.

### Codex

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.next-intl]
command = "npx"
args = ["-y", "next-intl-mcp-server"]
```

Restart Codex to load the server.

See the [Codex MCP documentation](https://developers.openai.com/codex/mcp) for more details.

<p align="right">(<a href="#top">back to top</a>)</p>

## Contributing

If you'd like to contribute, review our [contribution guidelines][contributing-url] and open an [issue][issues-url] or [pull request][pull-request-url].

<p align="right">(<a href="#top">back to top</a>)</p>

## Changelog

See [CHANGELOG][changelog-url] for a complete and human-readable history of changes.

<p align="right">(<a href="#top">back to top</a>)</p>

## License

Distributed under the MIT License. See [LICENSE][license-url] for details.

<p align="right">(<a href="#top">back to top</a>)</p>

[changelog-url]: https://github.com/demartini/next-intl-mcp-server/blob/main/CHANGELOG.md
[contributing-url]: https://github.com/demartini/.github/blob/main/CONTRIBUTING.md
[pull-request-url]: https://github.com/demartini/next-intl-mcp-server/pulls

[contributors-shield]: https://img.shields.io/github/contributors/demartini/next-intl-mcp-server.svg?style=for-the-badge&color=8bd5ca&labelColor=181926
[contributors-url]: https://github.com/demartini/next-intl-mcp-server/graphs/contributors
[forks-shield]: https://img.shields.io/github/forks/demartini/next-intl-mcp-server.svg?style=for-the-badge&color=8bd5ca&labelColor=181926
[forks-url]: https://github.com/demartini/next-intl-mcp-server/network/members
[issues-shield]: https://img.shields.io/github/issues/demartini/next-intl-mcp-server.svg?style=for-the-badge&color=8bd5ca&labelColor=181926
[issues-url]: https://github.com/demartini/next-intl-mcp-server/issues
[license-shield]: https://img.shields.io/github/license/demartini/next-intl-mcp-server.svg?style=for-the-badge&color=8bd5ca&labelColor=181926
[license-url]: https://github.com/demartini/next-intl-mcp-server/blob/main/LICENSE
[stars-shield]: https://img.shields.io/github/stars/demartini/next-intl-mcp-server.svg?style=for-the-badge&color=8bd5ca&labelColor=181926
[stars-url]: https://github.com/demartini/next-intl-mcp-server/stargazers
