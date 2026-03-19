// ─────────────────────────────────────────────────────────────────────────────
// utils/package-info.ts
//
// Type-safe bridge to package.json metadata.
//
// Why a separate module instead of importing package.json directly in index.ts:
//   - package.json fields are typed as `string | undefined` under
//     noUncheckedIndexedAccess. Centralising the validation here means the
//     rest of the codebase always receives `string`, never `string | undefined`.
//   - tsdown/rolldown resolves this import at build time and inlines the values
//     as string literals in the bundle — zero runtime overhead, no file I/O.
// ─────────────────────────────────────────────────────────────────────────────

import pkg from "../../package.json" with { type: "json" };

function requireField(value: string | undefined, field: string): string {
  if (!value) {
    throw new Error(`package.json is missing required field: "${field}"`);
  }
  return value;
}

/** Package name as declared in package.json (e.g. "mcp-next-intl") */
export const PACKAGE_NAME: string = requireField(pkg.name, "name");

/** Package version as declared in package.json (e.g. "1.0.0") */
export const PACKAGE_VERSION: string = requireField(pkg.version, "version");
