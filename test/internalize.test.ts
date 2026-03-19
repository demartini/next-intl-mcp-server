import { describe, expect, it } from "vitest";
import { internalize } from "../src/tools/internalize.ts";

// ─────────────────────────────────────────────────────────────────────────────
// Fixtures
// ─────────────────────────────────────────────────────────────────────────────

const SERVER_ASYNC = `
export default async function HeroSection() {
  return (
    <section>
      <h1>Welcome to our platform</h1>
      <p aria-label='Product tagline'>The best tool for teams.</p>
      <button>Get started</button>
    </section>
  );
}
`;

const CLIENT_COMPONENT = `
'use client';
export default function Toggle() {
  return <button onClick={() => {}}>Toggle feature</button>;
}
`;

const SHARED_COMPONENT = `
export default function Badge({ label }: { label: string }) {
  return <span className='badge'>{label}</span>;
}
`;

const WITH_NOISE = `
export default async function Card() {
  return (
    <div
      className='flex-col'
      data-testid='my-card'
      aria-label='Main content'
    >
      Hello world
    </div>
  );
}
`;

const WITH_SELECT_OPTIONS = `
export default function LangSelect() {
  return (
    <select>
      <option value='en'>English</option>
      <option value='pt'>Portuguese</option>
    </select>
  );
}
`;

// ─────────────────────────────────────────────────────────────────────────────
// Component type detection
// ─────────────────────────────────────────────────────────────────────────────

describe("internalize — component type detection", () => {
  it("detects async default export as server-async", () => {
    const { componentType, translationApi } = internalize(SERVER_ASYNC);
    expect(componentType).toBe("server-async");
    expect(translationApi).toBe("getTranslations");
  });

  it("detects 'use client' directive as client", () => {
    const { componentType, translationApi } = internalize(CLIENT_COMPONENT);
    expect(componentType).toBe("client");
    expect(translationApi).toBe("useTranslations");
  });

  it("detects non-async, non-client component as shared", () => {
    const { componentType, translationApi } = internalize(SHARED_COMPONENT);
    expect(componentType).toBe("shared");
    expect(translationApi).toBe("useTranslations");
  });

  it("detects component with hooks as client", () => {
    const src = `
export default function Counter() {
  const [n, setN] = useState(0);
  return <button onClick={() => setN(n + 1)}>Count</button>;
}`;
    const { componentType } = internalize(src);
    expect(componentType).toBe("client");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Namespace inference
// ─────────────────────────────────────────────────────────────────────────────

describe("internalize — namespace inference", () => {
  it("infers namespace from named async function", () => {
    const { namespace } = internalize(SERVER_ASYNC);
    expect(namespace).toBe("HeroSection");
  });

  it("infers namespace from arrow const export", () => {
    const src = "const PricingCard = () => <div>Price</div>;";
    const { namespace } = internalize(src);
    expect(namespace).toBe("PricingCard");
  });

  it("uses componentName override when provided", () => {
    const { namespace } = internalize(SERVER_ASYNC, "CustomNamespace");
    expect(namespace).toBe("CustomNamespace");
  });

  it("falls back to 'Component' when name cannot be inferred", () => {
    const { namespace } = internalize("export default () => <div>Hello</div>;");
    expect(namespace).toBe("Component");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// String extraction
// ─────────────────────────────────────────────────────────────────────────────

describe("internalize — string extraction", () => {
  it("extracts JSX text content", () => {
    const { extractedStrings } = internalize(SERVER_ASYNC);
    const texts = extractedStrings.map((s) => s.originalText);
    expect(texts).toContain("Welcome to our platform");
    expect(texts).toContain("Get started");
  });

  it("extracts aria-label attribute", () => {
    const { extractedStrings } = internalize(SERVER_ASYNC);
    const ariaStr = extractedStrings.find(
      (s) => s.attributeName === "aria-label"
    );
    expect(ariaStr?.originalText).toBe("Product tagline");
    expect(ariaStr?.context).toBe("aria");
  });

  it("does NOT extract value attribute (data identifiers, not i18n text)", () => {
    const { extractedStrings } = internalize(WITH_SELECT_OPTIONS);
    expect(extractedStrings.some((s) => s.attributeName === "value")).toBe(
      false
    );
  });

  it("extracts visible option text (JSX text)", () => {
    const { extractedStrings } = internalize(WITH_SELECT_OPTIONS);
    const texts = extractedStrings.map((s) => s.originalText);
    expect(texts).toContain("English");
    expect(texts).toContain("Portuguese");
  });

  it("filters out className kebab-case identifiers as noise", () => {
    const { extractedStrings } = internalize(WITH_NOISE);
    expect(extractedStrings.some((s) => s.originalText === "flex-col")).toBe(
      false
    );
  });

  it("filters out data-testid kebab values as noise", () => {
    const { extractedStrings } = internalize(WITH_NOISE);
    expect(extractedStrings.some((s) => s.originalText === "my-card")).toBe(
      false
    );
  });

  it("keeps aria-label text even when component has noise attributes", () => {
    const { extractedStrings } = internalize(WITH_NOISE);
    expect(
      extractedStrings.some((s) => s.originalText === "Main content")
    ).toBe(true);
  });

  it("generates unique camelCase keys for extracted strings", () => {
    const { extractedStrings } = internalize(SERVER_ASYNC);
    const keys = extractedStrings.map((s) => s.suggestedKey);
    const unique = new Set(keys);
    expect(unique.size).toBe(keys.length);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Source transformation
// ─────────────────────────────────────────────────────────────────────────────

describe("internalize — source transformation", () => {
  it("injects getTranslations import into server component", () => {
    const { internationalizedSource } = internalize(SERVER_ASYNC);
    expect(internationalizedSource).toContain("from 'next-intl/server'");
  });

  it("injects useTranslations import into client component", () => {
    const { internationalizedSource } = internalize(CLIENT_COMPONENT);
    expect(internationalizedSource).toContain("from 'next-intl'");
  });

  it("injects await getTranslations call into async function body", () => {
    const { internationalizedSource } = internalize(SERVER_ASYNC);
    expect(internationalizedSource).toContain(
      "await getTranslations('HeroSection')"
    );
  });

  it("replaces all hardcoded strings with t() calls", () => {
    const { internationalizedSource } = internalize(SERVER_ASYNC);
    expect(internationalizedSource).not.toContain("Welcome to our platform");
    expect(internationalizedSource).not.toContain("Get started");
    expect(internationalizedSource).not.toContain("Product tagline");
  });

  it("produces exactly one import statement (no duplication)", () => {
    const { internationalizedSource } = internalize(SERVER_ASYNC);
    const matches = internationalizedSource.match(/from 'next-intl/g) ?? [];
    expect(matches).toHaveLength(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Deduplication guard — re-internalizing already-transformed source
// ─────────────────────────────────────────────────────────────────────────────

describe("internalize — deduplication guard", () => {
  it("does not double-import when source already has next-intl/server", () => {
    const once = internalize(SERVER_ASYNC);
    const twice = internalize(once.internationalizedSource);
    const imports =
      twice.internationalizedSource.match(/from 'next-intl/g) ?? [];
    expect(imports).toHaveLength(1);
  });

  it("does not inject a second getTranslations call", () => {
    const once = internalize(SERVER_ASYNC);
    const twice = internalize(once.internationalizedSource);
    const calls =
      twice.internationalizedSource.match(/getTranslations\(/g) ?? [];
    expect(calls).toHaveLength(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Message JSON output
// ─────────────────────────────────────────────────────────────────────────────

describe("internalize — message JSON output", () => {
  it("produces a message object for the default locale", () => {
    const { messageJson } = internalize(SERVER_ASYNC, undefined, ["en"]);
    expect(messageJson.en?.HeroSection).toBeDefined();
  });

  it("produces message objects for all requested locales", () => {
    const { messageJson } = internalize(SERVER_ASYNC, undefined, [
      "en",
      "pt",
      "es",
    ]);
    expect(Object.keys(messageJson)).toHaveLength(3);
    expect(messageJson.pt?.HeroSection).toBeDefined();
  });

  it("uses original text as value for the default locale", () => {
    const { messageJson } = internalize(SERVER_ASYNC, undefined, ["en"]);
    const enMessages = messageJson.en?.HeroSection ?? {};
    expect(Object.values(enMessages)).toContain("Welcome to our platform");
  });

  it("uses [LOCALE] prefixed placeholder for non-default locales", () => {
    const { messageJson } = internalize(SERVER_ASYNC, undefined, ["en", "pt"]);
    const ptMessages = messageJson.pt?.HeroSection ?? {};
    expect(
      Object.values(ptMessages).some((v) => (v as string).startsWith("[PT]"))
    ).toBe(true);
  });
});
