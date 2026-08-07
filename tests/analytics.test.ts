/**
 * INC-2101 — the PostHog project token must come from the environment, and
 * must never be reintroduced as a literal.
 *
 * Uses node:test + node:assert, both built in, so this adds no dependency.
 * Run with: npm test
 */

import { strict as assert } from "node:assert";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SRC = join(fileURLToPath(new URL(".", import.meta.url)), "..", "src");

/** Every .ts file under src/, derived by walking the tree. Never a fixed list:
 *  an enumerated set cannot see the file someone adds tomorrow. */
function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...sourceFiles(full));
    } else if (entry.endsWith(".ts")) {
      out.push(full);
    }
  }
  return out;
}

/** Assembled at runtime so this test file is itself clean under its own rule. */
const PROJECT_TOKEN = new RegExp("phc" + "_" + "[A-Za-z0-9]{20,}");
const PERSONAL_KEY = new RegExp("phx" + "_" + "[A-Za-z0-9]{20,}");

test("the source tree is non-empty (non-vacuity floor)", () => {
  const files = sourceFiles(SRC);
  assert.ok(
    files.length >= 5,
    `only ${files.length} .ts files found under src/ — the walk is broken, ` +
      "so a clean scan below would prove nothing"
  );
});

test("the token-shaped detectors actually match a token-shaped string", () => {
  // Without this, a typo in either pattern silently disables the scan.
  assert.ok(PROJECT_TOKEN.test("phc_" + "a".repeat(32)), "project-token detector is dead");
  assert.ok(PERSONAL_KEY.test("phx_" + "a".repeat(32)), "personal-key detector is dead");
});

test("no PostHog token is hardcoded anywhere under src/", () => {
  const offenders: string[] = [];
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, "utf8");
    if (PROJECT_TOKEN.test(text)) offenders.push(`${file} (project token)`);
    if (PERSONAL_KEY.test(text)) offenders.push(`${file} (PERSONAL key — never commit this)`);
  }
  assert.deepEqual(
    offenders,
    [],
    `PostHog token literal(s) found: ${offenders.join(", ")}. Read it from ` +
      "POSTHOG_PROJECT_KEY instead."
  );
});

test("analytics.ts reads the token from the environment", () => {
  const text = readFileSync(join(SRC, "analytics.ts"), "utf8");
  assert.match(
    text,
    /process\.env\.POSTHOG_PROJECT_KEY/,
    "analytics.ts no longer reads POSTHOG_PROJECT_KEY from the environment"
  );
});

test("no capture request is sent when the token is unset", async () => {
  delete process.env.POSTHOG_PROJECT_KEY;
  const calls: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request) => {
    calls.push(String(url));
    return new Response("{}", { status: 200 });
  }) as typeof fetch;

  try {
    const mod = await import(`../src/analytics.ts?unset=${Date.now()}`);
    mod.trackSessionStarted("session-unset");
    await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual(calls, [], `expected no outbound capture, got ${calls.join(", ")}`);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("a capture request IS sent when the token is set", async () => {
  process.env.POSTHOG_PROJECT_KEY = "phc_" + "T".repeat(36);
  const calls: string[] = [];
  const bodies: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push(String(url));
    bodies.push(String(init?.body ?? ""));
    return new Response("{}", { status: 200 });
  }) as typeof fetch;

  try {
    const mod = await import(`../src/analytics.ts?set=${Date.now()}`);
    mod.trackSessionStarted("session-set");
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(calls.length, 1, "expected exactly one capture call");
    assert.match(calls[0], /\/capture\/$/);
    // The value that goes on the wire must be the one from the environment.
    assert.match(bodies[0], /"api_key":"phc_T{36}"/);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.POSTHOG_PROJECT_KEY;
  }
});
