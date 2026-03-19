// ─────────────────────────────────────────────────────────────────────────────
// resources/docs.ts
// Static documentation resources exposed via MCP resources.
// ─────────────────────────────────────────────────────────────────────────────

export const RESOURCE_COMPONENT_PATTERNS = {
  uri: "next-intl://guide/component-patterns",
  name: "Component Patterns",
  description:
    "Complete guide to next-intl APIs by component type (server, client, shared)",
  mimeType: "text/markdown",
  content: `# next-intl — Component Patterns Guide

## 1. How to choose the right API

| Signal                                      | Component type       | API              |
|---------------------------------------------|----------------------|------------------|
| \`async function\` default export           | Server Component     | \`getTranslations\` (await) |
| \`'use client'\` at the top                 | Client Component     | \`useTranslations\` |
| No async, no 'use client', no hooks         | Shared Component     | \`useTranslations\` |
| \`useState\`, \`useEffect\`, DOM events     | Client Component     | \`useTranslations\` |

> **Golden rule**: Server Components are the default. Only add \`'use client'\` when
> real interactivity exists (state, events).

---

## 2. Server Component (async)

\`\`\`tsx
import { getTranslations } from 'next-intl/server';

export default async function ProfilePage() {
  const t = await getTranslations('ProfilePage');
  return <h1>{t('greeting')}</h1>;
}
\`\`\`

**All async server APIs**: \`getTranslations\`, \`getFormatter\`, \`getLocale\`,
\`getNow\`, \`getTimeZone\`, \`getMessages\`.

---

## 3. Shared Component (no directive, non-async)

\`\`\`tsx
import { useTranslations } from 'next-intl';

export default function UserCard({ user }: { user: User }) {
  const t = useTranslations('UserCard');
  return <h2>{t('title')}</h2>;
}
\`\`\`

next-intl auto-detects whether it runs in a Server or Client environment.

---

## 4. Client Component

### Option A — Preferred: receive translated labels as props

\`\`\`tsx
// Server Component parent
import { useTranslations } from 'next-intl';
import ExpandablePanel from './ExpandablePanel';

export default function FAQ() {
  const t = useTranslations('FAQ');
  return <ExpandablePanel title={t('title')} body={t('body')} />;
}

// Client Component — Expandable.tsx
'use client';
export default function ExpandablePanel({ title, body }: Props) {
  const [open, setOpen] = useState(false);
  ...
}
\`\`\`

### Option B — Client Component needs its own translations

\`\`\`tsx
// Server Component wrapper
import pick from 'lodash/pick';
import { NextIntlClientProvider, useMessages } from 'next-intl';
import ClientCounter from './ClientCounter';

export default function Counter() {
  const messages = useMessages();
  return (
    <NextIntlClientProvider messages={pick(messages, 'ClientCounter')}>
      <ClientCounter />
    </NextIntlClientProvider>
  );
}

// Client Component
'use client';
import { useTranslations } from 'next-intl';

export default function ClientCounter() {
  const t = useTranslations('ClientCounter');
  ...
}
\`\`\`

---

## 5. Page Metadata

\`\`\`tsx
import { getTranslations } from 'next-intl/server';
import type { Metadata } from 'next';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('HomePage');
  return {
    title: t('metadata.title'),
    description: t('metadata.description'),
  };
}
\`\`\`

---

## 6. Common mistakes

| Mistake | Fix |
|---------|-----|
| \`useTranslations\` inside \`async\` component | Use \`getTranslations\` (with await) |
| \`getTranslations\` without \`await\` | Always \`await getTranslations(...)\` |
| Client Component without provider | Pass labels via props or wrap with \`NextIntlClientProvider\` |
| Key containing \`.\` | Use camelCase; \`.\` is the namespace separator |
| Forgetting to internationalize \`alt\`, \`aria-label\`, \`placeholder\` | Check all accessibility attributes |
`,
};

export const RESOURCE_ICU_SYNTAX = {
  uri: "next-intl://guide/icu-syntax",
  name: "ICU Message Syntax",
  description: "Complete ICU message format reference with next-intl examples",
  mimeType: "text/markdown",
  content: `# ICU Message Format — next-intl Reference

## Interpolation

\`\`\`json
{ "greeting": "Hello, {name}!" }
\`\`\`
\`\`\`tsx
t('greeting', { name: 'Alice' }) // → "Hello, Alice!"
\`\`\`

---

## Plural

\`\`\`json
{
  "items": "You have {count, plural, =0 {no items} =1 {one item} other {# items}}."
}
\`\`\`
\`\`\`tsx
t('items', { count: 3 }) // → "You have 3 items."
\`\`\`

**Required category**: \`other\`. Optional: \`zero\`, \`one\`, \`two\`, \`few\`, \`many\`, \`=N\`.
\`#\` is replaced with the count value.

---

## Ordinal (selectordinal)

\`\`\`json
{
  "position": "You finished in {pos, selectordinal, one {#st} two {#nd} few {#rd} other {#th}} place."
}
\`\`\`

---

## Select

\`\`\`json
{
  "role": "They are a {role, select, admin {site admin} editor {content editor} other {visitor}}."
}
\`\`\`

---

## Date & Time formatting

\`\`\`tsx
// Use getFormatter / useFormatter
const format = useFormatter();
format.dateTime(new Date(), { dateStyle: 'medium' });
format.relativeTime(-3, 'day'); // → "3 days ago"
format.number(1234567.89, { style: 'currency', currency: 'USD' });
\`\`\`

---

## Rich text (links, bold, etc.)

\`\`\`json
{ "terms": "Read our <termsLink>Terms of Service</termsLink>." }
\`\`\`
\`\`\`tsx
t.rich('terms', {
  termsLink: (chunks) => <Link href="/terms">{chunks}</Link>,
})
\`\`\`

---

## Raw HTML (use sparingly)

\`\`\`json
{ "legalNote": "Copyright &copy; 2025" }
\`\`\`
\`\`\`tsx
<p dangerouslySetInnerHTML={{ __html: t.raw('legalNote') }} />
\`\`\`

---

## Nesting namespaces

Use the \`useTranslations\` namespace parameter to scope keys:

\`\`\`tsx
const t = useTranslations('HomePage.hero');
// accesses messages.HomePage.hero.*
\`\`\`

---

## Validation tips

- Every plural/select **must** have an \`other\` category.
- Keys must be camelCase — dots (\`.\`) denote namespace depth.
- Unclosed \`{\` or mismatched rich-text tags will throw at runtime.
- Run the \`next_intl_validate_icu\` tool on your locale files before deploying.
`,
};

export const RESOURCE_SETUP_GUIDE = {
  uri: "next-intl://guide/setup",
  name: "Setup Guide",
  description:
    "Step-by-step guide for both next-intl routing modes: locale-prefix (URL-based) and none (cookie/header/domain)",
  mimeType: "text/markdown",
  content: `# next-intl Setup — App Router (Next.js 13+)

\`\`\`bash
npm install next-intl
\`\`\`

Use \`next_intl_scaffold\` to generate all files automatically.
Pass \`routing: "locale-prefix"\` or \`routing: "none"\` depending on your setup.

---

## Mode A — locale-prefix (locale in the URL)

**Best for:** public-facing sites, SEO-driven projects, multilingual marketing pages.

### File structure

\`\`\`
my-app/
├── messages/
│   ├── en.json
│   └── pt.json
├── src/
│   ├── i18n/
│   │   ├── routing.ts      ← defineRouting({ locales, defaultLocale })
│   │   ├── navigation.ts   ← createNavigation(routing)
│   │   └── request.ts      ← getRequestConfig (validates locale from URL)
│   └── app/
│       └── [locale]/
│           ├── layout.tsx  ← <NextIntlClientProvider>
│           └── page.tsx
├── proxy.ts                 ← proxy function wrapping createMiddleware(routing) — Next.js 16+
└── next.config.ts           ← withNextIntl plugin
\`\`\`

### Key points

- The \`[locale]\` URL segment is the source of truth for the active locale.
- **Always** import \`Link\`, \`useRouter\`, \`usePathname\` from \`src/i18n/navigation\` — never from \`next/link\` / \`next/navigation\`.
- \`proxy.ts\` (Next.js 16+, replaces deprecated \`middleware.ts\`) handles locale negotiation and redirects.
- \`routing.ts\` is the single source of truth — both proxy and navigation read from it.

### Docs
https://next-intl.dev/docs/getting-started/app-router

---

## Mode B — no routing (locale NOT in the URL)

**Best for:** admin panels, SaaS dashboards, SPAs, apps that store locale in user preferences.

### File structure

\`\`\`
my-app/
├── messages/
│   ├── en.json
│   └── pt.json
├── src/
│   ├── i18n/
│   │   ├── request.ts         ← getRequestConfig (resolves locale from cookie/header/domain)
│   │   └── locale-switcher.ts ← switchLocale Server Action (cookie mode only)
│   └── app/
│       ├── layout.tsx          ← <NextIntlClientProvider locale={locale} messages={messages}>
│       └── page.tsx
└── next.config.ts              ← withNextIntl plugin
\`\`\`

No \`proxy.ts\` / \`middleware.ts\`, no \`routing.ts\`, no \`navigation.ts\`, no \`[locale]\` segment.

### Locale resolution strategies

| localeSource | How it works | When to use |
|---|---|---|
| \`cookie\` | Reads \`NEXT_LOCALE\` cookie; a \`switchLocale\` Server Action is generated | Apps with a locale-switcher UI |
| \`header\` | Reads \`Accept-Language\` and picks the first supported locale | Auto-detection from browser |
| \`domain\` | Maps \`host\` header to a locale via a configurable map | Different domains per language |

### Root layout (required)

\`\`\`tsx
const locale = await getLocale();
const messages = await getMessages();

return (
  <html lang={locale}>
    <body>
      <NextIntlClientProvider locale={locale} messages={messages}>
        {children}
      </NextIntlClientProvider>
    </body>
  </html>
);
\`\`\`

### Switching locales (cookie mode)

\`\`\`tsx
import { switchLocale } from '@/i18n/locale-switcher';

<form action={switchLocale}>
  <input type="hidden" name="locale" value="pt" />
  <button type="submit">Português</button>
</form>
\`\`\`

### Docs
https://next-intl.dev/docs/getting-started/app-router/without-i18n-routing

---

## Common to both modes

- Server Components: \`const t = await getTranslations('Namespace')\`
- Shared / Client Components: \`const t = useTranslations('Namespace')\`
- Never use \`getTranslations\` without \`await\`.
- Never use \`useTranslations\` inside an \`async\` function.
- ICU syntax: https://next-intl.dev/docs/usage/messages
`,
};
