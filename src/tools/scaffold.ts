// ─────────────────────────────────────────────────────────────────────────────
// tools/scaffold.ts
// Generates the complete next-intl configuration boilerplate for a new
// or existing Next.js App Router project.
//
// Supports two routing modes:
//   "locale-prefix" — Standard [locale] URL prefix + proxy.ts (default)
//   "none"          — No URL changes; locale resolved from cookie/header/DB
// ─────────────────────────────────────────────────────────────────────────────

export type RoutingMode = "locale-prefix" | "none";

/** How the locale is resolved in the "none" routing mode. */
export type LocaleSource = "cookie" | "header" | "domain";

export interface ScaffoldOptions {
  defaultLocale: string;
  /**
   * Only used when routing === "none".
   * Tells the scaffold how the locale will be resolved at runtime.
   * Defaults to "cookie".
   */
  localeSource?: LocaleSource;
  locales: string[];
  /**
   * "locale-prefix" — locale appears in the URL (/en/about, /pt/about).
   *   Generates: routing.ts, navigation.ts, request.ts, proxy.ts, app/[locale]/layout.tsx
   *
   * "none" — locale is NOT in the URL. Useful for SPAs, admin panels, or apps
   *   that store locale in a cookie / user preference.
   *   Generates: request.ts (standalone), app/layout.tsx, optional cookie helpers
   */
  routing?: RoutingMode;
  /** Project source directory (e.g. "src" or "."). Defaults to "src". */
  srcDir?: string;
}

export interface ScaffoldFile {
  content: string;
  description: string;
  path: string;
}

export interface ScaffoldResult {
  files: ScaffoldFile[];
  installCommand: string;
  routingMode: RoutingMode;
  setupSteps: string[];
}

// ── Module-level regex constants ─────────────────────────────────────────────

const LEADING_CURRENT_DIR_PATTERN = /^\.\/$/; // matches "./" prefix
const TRAILING_SLASH_PATTERN = /\/$/; // matches trailing "/"

// ── Path helper ───────────────────────────────────────────────────────────────
// Joins srcDir with subpath segments, handling the empty-srcDir case gracefully.
// src("", "i18n/routing.ts")  → "i18n/routing.ts"
// src("src", "i18n/routing.ts") → "src/i18n/routing.ts"
function src(srcDir: string, ...parts: string[]): string {
  return srcDir ? [srcDir, ...parts].join("/") : parts.join("/");
}

// ─────────────────────────────────────────────────────────────────────────────
// MODE A — locale-prefix
// ─────────────────────────────────────────────────────────────────────────────

function genRouting(
  locales: string[],
  defaultLocale: string,
  srcDir: string
): ScaffoldFile {
  const localesLiteral = locales.map((l) => `'${l}'`).join(", ");
  return {
    path: src(srcDir, "i18n/routing.ts"),
    description:
      "Defines supported locales and default locale for next-intl routing",
    content: `import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  // All supported locales
  locales: [${localesLiteral}],

  // Default locale when no prefix is matched
  defaultLocale: '${defaultLocale}',

  // Uncomment to always show locale prefix in URLs (default: 'as-needed')
  // localePrefix: 'always',
});
`,
  };
}

function genNavigation(srcDir: string): ScaffoldFile {
  return {
    path: src(srcDir, "i18n/navigation.ts"),
    description:
      "Re-exports locale-aware navigation helpers (Link, redirect, usePathname, useRouter)",
    content: `import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

// Always import these from here instead of next/link or next/navigation.
// They automatically prefix hrefs with the active locale.
export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
`,
  };
}

function genRequestWithRouting(srcDir: string): ScaffoldFile {
  return {
    path: src(srcDir, "i18n/request.ts"),
    description:
      "Server-side i18n config — validates locale against routing and loads messages",
    content: `import { getRequestConfig } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  // requestLocale comes from the [locale] URL segment, negotiated by proxy.ts.
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  return {
    locale,
    messages: (await import(\`../../messages/\${locale}.json\`)).default,
  };
});
`,
  };
}

function genProxy(srcDir: string): ScaffoldFile {
  return {
    // Next.js 16+: middleware.ts is deprecated, renamed to proxy.ts.
    // The exported function is also renamed from `middleware` to `proxy`.
    // next-intl's createMiddleware still works — just invoke it from `proxy`.
    path: "proxy.ts",
    description:
      "Next.js 16+ proxy.ts — handles locale detection, negotiation, and URL rewriting. " +
      "On Next.js ≤15 rename this file to middleware.ts and the function to middleware.",
    content: `import createMiddleware from 'next-intl/middleware';
import type { NextRequest } from 'next/server';
import { routing } from './${srcDir ? `${srcDir}/` : ""}i18n/routing';

// next-intl locale negotiation handler
const intlProxy = createMiddleware(routing);

// Next.js 16+: this file is proxy.ts, exported function is \`proxy\`.
// On Next.js ≤15: rename this file to middleware.ts and this function to \`middleware\`.
export function proxy(request: NextRequest) {
  return intlProxy(request);
}

export const config = {
  // Match all pathnames except Next.js internals and static files.
  matcher: [
    '/((?!_next|_vercel|.*\\\\..*).*)',
    '/',
  ],
};
`,
  };
}

function genLocaleLayout(srcDir: string): ScaffoldFile {
  return {
    path: src(srcDir, "app/[locale]/layout.tsx"),
    description: "Root layout for the [locale] dynamic segment",
    content: `import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { notFound } from 'next/navigation';
import { routing } from '../../i18n/routing';
import type { ReactNode } from 'react';

interface Props {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;

  // Reject unsupported locales with a 404
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  return (
    <html lang={locale}>
      <body>
        {/* NextIntlClientProvider makes messages available to Client Components */}
        <NextIntlClientProvider>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
`,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// MODE B — no routing
// ─────────────────────────────────────────────────────────────────────────────

function genRequestNoRouting(
  locales: string[],
  defaultLocale: string,
  localeSource: LocaleSource,
  srcDir: string
): ScaffoldFile {
  const localesLiteral = locales.map((l) => `'${l}'`).join(" | ");
  const supportedLiteral = locales.map((l) => `'${l}'`).join(", ");

  const resolverBySource: Record<LocaleSource, string> = {
    cookie: `  // Read locale from a cookie set by your locale-switcher UI.
  // The cookie name is arbitrary — keep it consistent with your switcher.
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get('NEXT_LOCALE')?.value;
  const locale: SupportedLocale = isSupported(cookieLocale) ? cookieLocale : '${defaultLocale}';`,

    header: `  // Read locale from the Accept-Language request header.
  const headerStore = await headers();
  const acceptLanguage = headerStore.get('accept-language') ?? '';
  // Naively pick the first matching supported locale.
  const preferred = acceptLanguage.split(',').map((s) => s.split(';')[0]?.trim());
  const headerLocale = preferred.find(isSupported);
  const locale: SupportedLocale = headerLocale ?? '${defaultLocale}';`,

    domain: `  // Map request hostname to a locale.
  // Update the domainMap to match your production domains.
  const headerStore = await headers();
  const host = headerStore.get('host') ?? '';
  const domainMap: Record<string, SupportedLocale> = {
    // 'example.com': 'en',
    // 'example.pt': 'pt',
  };
  const locale: SupportedLocale = domainMap[host] ?? '${defaultLocale}';`,
  };

  const importsForSource: Record<LocaleSource, string> = {
    cookie: `import { cookies } from 'next/headers';`,
    header: `import { headers } from 'next/headers';`,
    domain: `import { headers } from 'next/headers';`,
  };

  return {
    path: src(srcDir, "i18n/request.ts"),
    description: `Server-side i18n config — resolves locale from ${localeSource} (no URL routing)`,
    content: `import { getRequestConfig } from 'next-intl/server';
${importsForSource[localeSource]}

type SupportedLocale = ${localesLiteral};
const SUPPORTED_LOCALES: SupportedLocale[] = [${supportedLiteral}];

function isSupported(locale: string | undefined): locale is SupportedLocale {
  return SUPPORTED_LOCALES.includes(locale as SupportedLocale);
}

export default getRequestConfig(async () => {
${resolverBySource[localeSource]}

  return {
    locale,
    messages: (await import(\`../../messages/\${locale}.json\`)).default,
  };
});
`,
  };
}

function genLocaleSwitcherCookie(
  locales: string[],
  srcDir: string
): ScaffoldFile {
  const localesLiteral = locales.map((l) => `'${l}'`).join(", ");
  return {
    path: src(srcDir, "i18n/locale-switcher.ts"),
    description:
      "Server Action to switch locale — sets the NEXT_LOCALE cookie and revalidates the page",
    content: `'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';

const SUPPORTED_LOCALES = [${localesLiteral}] as const;
type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

function isSupported(locale: string): locale is SupportedLocale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(locale);
}

/**
 * Server Action — call from a locale selector component.
 *
 * @example
 * <form action={switchLocale}>
 *   <input type="hidden" name="locale" value="pt" />
 *   <button type="submit">Português</button>
 * </form>
 */
export async function switchLocale(formData: FormData): Promise<void> {
  const locale = formData.get('locale');
  if (typeof locale !== 'string' || !isSupported(locale)) return;

  const cookieStore = await cookies();
  cookieStore.set('NEXT_LOCALE', locale, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365, // 1 year
    sameSite: 'lax',
  });

  revalidatePath('/', 'layout');
}
`,
  };
}

function genRootLayout(srcDir: string): ScaffoldFile {
  return {
    path: src(srcDir, "app/layout.tsx"),
    description:
      "Root layout without [locale] segment — locale is resolved at request time, not from URL",
    content: `import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

export default async function RootLayout({ children }: Props) {
  // Locale is resolved in src/i18n/request.ts — not from the URL.
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body>
        {/*
          Pass messages explicitly so Client Components can access them.
          This is required when there is no [locale] URL segment.
        */}
        <NextIntlClientProvider locale={locale} messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
`,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared generators
// ─────────────────────────────────────────────────────────────────────────────

function genNextConfig(srcDir: string): ScaffoldFile {
  return {
    path: "next.config.ts",
    description: "Next.js config with next-intl plugin",
    content: `import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin(
  // Point to your request config file.
  './${src(srcDir, "i18n/request.ts")}'
);

const nextConfig: NextConfig = {
  // Add your other Next.js config here.
};

export default withNextIntl(nextConfig);
`,
  };
}

function genMessages(locales: string[], defaultLocale: string): ScaffoldFile[] {
  return locales.map((locale) => ({
    path: `messages/${locale}.json`,
    description: `Message catalog for locale "${locale}"`,
    content: JSON.stringify(
      {
        HomePage: {
          title:
            locale === defaultLocale
              ? "Welcome"
              : `[${locale.toUpperCase()}] Welcome`,
          description:
            locale === defaultLocale
              ? "This is the home page."
              : `[${locale.toUpperCase()}] This is the home page.`,
        },
      },
      null,
      2
    ),
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

export function scaffold(options: ScaffoldOptions): ScaffoldResult {
  const {
    locales,
    defaultLocale,
    routing = "locale-prefix",
    localeSource = "cookie",
    srcDir: rawSrcDir = "src",
  } = options;

  // Normalize srcDir so that:
  //   "."       → ""   (paths become "i18n/routing.ts" not "./i18n/routing.ts")
  //   "src"     → "src"
  //   "./src"   → "src"
  //   "src/"    → "src"
  const srcDir =
    rawSrcDir === "." || rawSrcDir === "./"
      ? ""
      : rawSrcDir
          .replace(LEADING_CURRENT_DIR_PATTERN, "")
          .replace(TRAILING_SLASH_PATTERN, "");

  const files: ScaffoldFile[] = [];

  if (routing === "locale-prefix") {
    // ── Mode A: locale in URL ──────────────────────────────────────────────
    files.push(
      genRouting(locales, defaultLocale, srcDir),
      genNavigation(srcDir),
      genRequestWithRouting(srcDir),
      genProxy(srcDir),
      genNextConfig(srcDir),
      genLocaleLayout(srcDir),
      ...genMessages(locales, defaultLocale)
    );
  } else {
    // ── Mode B: no routing ────────────────────────────────────────────────
    files.push(
      genRequestNoRouting(locales, defaultLocale, localeSource, srcDir),
      genNextConfig(srcDir),
      genRootLayout(srcDir),
      ...genMessages(locales, defaultLocale)
    );

    // Cookie mode ships with a ready-to-use Server Action switcher
    if (localeSource === "cookie") {
      files.push(genLocaleSwitcherCookie(locales, srcDir));
    }
  }

  const setupSteps =
    routing === "locale-prefix"
      ? [
          "1. Run: npm install next-intl",
          "2. Copy the generated files into your project.",
          "3. Move app/ to app/[locale]/ — keep your existing page.tsx and layout.tsx inside it.",
          "4. Replace next.config.(js|ts) with the generated next.config.ts.",
          "5. Place proxy.ts at the project root (same level as next.config.ts). This replaces middleware.ts in Next.js 16+.",
          `6. Start your dev server and open http://localhost:3000/${defaultLocale}`,
          `7. Import Link, useRouter, usePathname from src('i18n/navigation') (NOT from next/link or next/navigation).`,
          `8. Server Components: const t = await getTranslations('Namespace')`,
          `9. Client Components: const t = useTranslations('Namespace') — wrap with NextIntlClientProvider if needed.`,
          "10. Full guide: https://next-intl.dev/docs/getting-started/app-router",
        ]
      : [
          "1. Run: npm install next-intl",
          "2. Copy the generated files into your project.",
          "3. Replace next.config.(js|ts) with the generated next.config.ts.",
          "4. Keep your existing app/layout.tsx or replace it with the generated one.",
          "5. No proxy.ts / middleware.ts required — the locale is resolved inside request.ts.",
          localeSource === "cookie"
            ? `6. Use the switchLocale Server Action (${src(srcDir, "i18n/locale-switcher.ts")}) in a locale-selector form.`
            : `6. Ensure the ${localeSource} carries the locale value at runtime.`,
          `7. Server Components: const t = await getTranslations('Namespace')`,
          `8. Client Components: const t = useTranslations('Namespace') — NextIntlClientProvider in layout already passes messages.`,
          "9. There are NO locale-prefixed URLs — do NOT use createNavigation.",
          "10. Full guide: https://next-intl.dev/docs/getting-started/app-router/without-i18n-routing",
        ];

  return {
    routingMode: routing,
    files,
    setupSteps,
    installCommand: "npm install next-intl",
  };
}
