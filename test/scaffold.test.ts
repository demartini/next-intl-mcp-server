import { describe, expect, it } from "vitest";
import type { ScaffoldFile } from "../src/tools/scaffold.ts";
import { scaffold } from "../src/tools/scaffold.ts";

// ── Module-level regex constants ──────────────────────────────────────────────
const RE_NO_PROXY_OR_MIDDLEWARE = /no.*proxy|no.*middleware/i;

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

const file = (files: ScaffoldFile[], path: string): ScaffoldFile | undefined =>
  files.find((f) => f.path === path);

const content = (files: ScaffoldFile[], path: string): string =>
  file(files, path)?.content ?? "";

const paths = (files: ScaffoldFile[]): string[] => files.map((f) => f.path);

// ─────────────────────────────────────────────────────────────────────────────
// locale-prefix mode — file set
// ─────────────────────────────────────────────────────────────────────────────

describe("scaffold — locale-prefix — file set", () => {
  const { files } = scaffold({
    locales: ["en", "pt", "es"],
    defaultLocale: "en",
    routing: "locale-prefix",
  });

  it("generates proxy.ts (Next.js 16+)", () => {
    expect(paths(files)).toContain("proxy.ts");
  });

  it("does NOT generate middleware.ts", () => {
    expect(paths(files)).not.toContain("middleware.ts");
  });

  it("generates routing.ts", () => {
    expect(paths(files)).toContain("src/i18n/routing.ts");
  });

  it("generates navigation.ts", () => {
    expect(paths(files)).toContain("src/i18n/navigation.ts");
  });

  it("generates request.ts", () => {
    expect(paths(files)).toContain("src/i18n/request.ts");
  });

  it("generates next.config.ts", () => {
    expect(paths(files)).toContain("next.config.ts");
  });

  it("generates [locale] root layout", () => {
    expect(paths(files)).toContain("src/app/[locale]/layout.tsx");
  });

  it("generates one message file per locale", () => {
    const msgFiles = files.filter((f) => f.path.startsWith("messages/"));
    expect(msgFiles).toHaveLength(3);
    expect(paths(msgFiles)).toContain("messages/en.json");
    expect(paths(msgFiles)).toContain("messages/pt.json");
    expect(paths(msgFiles)).toContain("messages/es.json");
  });

  it("does NOT generate locale-switcher.ts", () => {
    expect(paths(files)).not.toContain("src/i18n/locale-switcher.ts");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// locale-prefix mode — proxy.ts content
// ─────────────────────────────────────────────────────────────────────────────

describe("scaffold — locale-prefix — proxy.ts", () => {
  const { files } = scaffold({
    locales: ["en"],
    defaultLocale: "en",
    routing: "locale-prefix",
  });

  it("exports a function named 'proxy'", () => {
    expect(content(files, "proxy.ts")).toContain("export function proxy(");
  });

  it("uses createMiddleware from next-intl/middleware", () => {
    expect(content(files, "proxy.ts")).toContain("createMiddleware");
  });

  it("imports NextRequest from next/server", () => {
    expect(content(files, "proxy.ts")).toContain("NextRequest");
  });

  it("includes a backwards-compat comment for Next.js ≤15", () => {
    expect(content(files, "proxy.ts")).toContain("middleware.ts");
  });

  it("includes a matcher config export", () => {
    expect(content(files, "proxy.ts")).toContain("export const config");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// locale-prefix mode — no stray middleware.ts references
// ─────────────────────────────────────────────────────────────────────────────

describe("scaffold — locale-prefix — stray middleware.ts refs", () => {
  const { files } = scaffold({
    locales: ["en", "pt"],
    defaultLocale: "en",
    routing: "locale-prefix",
  });

  it("does not reference middleware.ts in any file except proxy.ts", () => {
    const nonProxy = files.filter((f) => f.path !== "proxy.ts");
    const stray = nonProxy.filter((f) => f.content.includes("middleware.ts"));
    expect(stray).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// locale-prefix mode — layout content
// ─────────────────────────────────────────────────────────────────────────────

describe("scaffold — locale-prefix — [locale] layout", () => {
  const { files } = scaffold({
    locales: ["en"],
    defaultLocale: "en",
    routing: "locale-prefix",
  });

  it("uses NextIntlClientProvider", () => {
    expect(content(files, "src/app/[locale]/layout.tsx")).toContain(
      "NextIntlClientProvider"
    );
  });

  it("calls notFound() for unsupported locales", () => {
    expect(content(files, "src/app/[locale]/layout.tsx")).toContain(
      "notFound()"
    );
  });

  it("uses hasLocale for locale validation", () => {
    expect(content(files, "src/app/[locale]/layout.tsx")).toContain(
      "hasLocale"
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// none mode — file set
// ─────────────────────────────────────────────────────────────────────────────

describe("scaffold — none mode — file set", () => {
  const { files } = scaffold({
    locales: ["en", "pt"],
    defaultLocale: "en",
    routing: "none",
    localeSource: "cookie",
  });

  it("does NOT generate proxy.ts", () => {
    expect(paths(files)).not.toContain("proxy.ts");
  });

  it("does NOT generate routing.ts", () => {
    expect(paths(files)).not.toContain("src/i18n/routing.ts");
  });

  it("does NOT generate navigation.ts", () => {
    expect(paths(files)).not.toContain("src/i18n/navigation.ts");
  });

  it("generates request.ts", () => {
    expect(paths(files)).toContain("src/i18n/request.ts");
  });

  it("generates root layout (no [locale] segment)", () => {
    expect(paths(files)).toContain("src/app/layout.tsx");
    expect(paths(files)).not.toContain("src/app/[locale]/layout.tsx");
  });

  it("generates next.config.ts", () => {
    expect(paths(files)).toContain("next.config.ts");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// none mode — root layout content
// ─────────────────────────────────────────────────────────────────────────────

describe("scaffold — none mode — root layout", () => {
  const { files } = scaffold({
    locales: ["en"],
    defaultLocale: "en",
    routing: "none",
    localeSource: "cookie",
  });

  it("calls getLocale() from next-intl/server", () => {
    expect(content(files, "src/app/layout.tsx")).toContain("getLocale");
  });

  it("calls getMessages() from next-intl/server", () => {
    expect(content(files, "src/app/layout.tsx")).toContain("getMessages");
  });

  it("passes locale prop to NextIntlClientProvider", () => {
    expect(content(files, "src/app/layout.tsx")).toContain("locale={locale}");
  });

  it("passes messages prop to NextIntlClientProvider", () => {
    expect(content(files, "src/app/layout.tsx")).toContain(
      "messages={messages}"
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// none+cookie — locale-switcher Server Action
// ─────────────────────────────────────────────────────────────────────────────

describe("scaffold — none+cookie — locale-switcher", () => {
  const { files } = scaffold({
    locales: ["en", "pt"],
    defaultLocale: "en",
    routing: "none",
    localeSource: "cookie",
  });

  it("generates locale-switcher.ts", () => {
    expect(paths(files)).toContain("src/i18n/locale-switcher.ts");
  });

  it("exports switchLocale Server Action", () => {
    expect(content(files, "src/i18n/locale-switcher.ts")).toContain(
      "switchLocale"
    );
  });

  it("uses NEXT_LOCALE cookie name", () => {
    expect(content(files, "src/i18n/locale-switcher.ts")).toContain(
      "NEXT_LOCALE"
    );
  });

  it("uses 'use server' directive", () => {
    expect(content(files, "src/i18n/locale-switcher.ts")).toContain(
      "'use server'"
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// none+header — Accept-Language resolver
// ─────────────────────────────────────────────────────────────────────────────

describe("scaffold — none+header", () => {
  const { files } = scaffold({
    locales: ["en", "pt"],
    defaultLocale: "en",
    routing: "none",
    localeSource: "header",
  });

  it("reads Accept-Language header in request.ts", () => {
    expect(content(files, "src/i18n/request.ts")).toContain("accept-language");
  });

  it("does NOT generate locale-switcher.ts", () => {
    expect(paths(files)).not.toContain("src/i18n/locale-switcher.ts");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// none+domain — hostname resolver
// ─────────────────────────────────────────────────────────────────────────────

describe("scaffold — none+domain", () => {
  const { files } = scaffold({
    locales: ["en", "pt"],
    defaultLocale: "en",
    routing: "none",
    localeSource: "domain",
  });

  it("uses a domainMap in request.ts", () => {
    expect(content(files, "src/i18n/request.ts")).toContain("domainMap");
  });

  it("reads the host header", () => {
    expect(content(files, "src/i18n/request.ts")).toContain("host");
  });

  it("does NOT generate locale-switcher.ts", () => {
    expect(paths(files)).not.toContain("src/i18n/locale-switcher.ts");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// srcDir override
// ─────────────────────────────────────────────────────────────────────────────

describe("scaffold — srcDir override", () => {
  it('srcDir "." produces paths without leading ./ prefix', () => {
    const { files } = scaffold({
      locales: ["en"],
      defaultLocale: "en",
      routing: "locale-prefix",
      srcDir: ".",
    });
    expect(paths(files)).toContain("i18n/routing.ts");
    expect(paths(files)).toContain("app/[locale]/layout.tsx");
    expect(paths(files)).not.toContain("./i18n/routing.ts");
  });

  it('srcDir "app/src" nests paths correctly', () => {
    const { files } = scaffold({
      locales: ["en"],
      defaultLocale: "en",
      routing: "locale-prefix",
      srcDir: "app/src",
    });
    expect(paths(files)).toContain("app/src/i18n/routing.ts");
    expect(paths(files)).toContain("app/src/app/[locale]/layout.tsx");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Setup steps
// ─────────────────────────────────────────────────────────────────────────────

describe("scaffold — setup steps", () => {
  it("locale-prefix steps mention proxy.ts", () => {
    const { setupSteps } = scaffold({
      locales: ["en"],
      defaultLocale: "en",
      routing: "locale-prefix",
    });
    expect(setupSteps.some((s) => s.includes("proxy.ts"))).toBe(true);
  });

  it("none mode steps mention no proxy.ts/middleware.ts required", () => {
    const { setupSteps } = scaffold({
      locales: ["en"],
      defaultLocale: "en",
      routing: "none",
    });
    expect(setupSteps.some((s) => RE_NO_PROXY_OR_MIDDLEWARE.test(s))).toBe(
      true
    );
  });

  it("none+cookie steps reference locale-switcher.ts", () => {
    const { setupSteps } = scaffold({
      locales: ["en"],
      defaultLocale: "en",
      routing: "none",
      localeSource: "cookie",
    });
    expect(setupSteps.some((s) => s.includes("locale-switcher"))).toBe(true);
  });
});
