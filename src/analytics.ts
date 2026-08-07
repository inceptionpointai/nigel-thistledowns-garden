// Patched analytics.ts — PII stripped (no IP, no user-agent)

/**
 * Analytics Module — Structured logging, PostHog tracking, and in-memory stats
 * 
 * Provides:
 * 1. JSONL file logging (append-mode) to logs/usage.jsonl
 * 2. PostHog event tracking (fire-and-forget, non-blocking)
 * 3. In-memory stats for the /stats endpoint
 * 
 * PRIVACY: No personally identifiable information (IP, user-agent) is collected or stored.
 * All tracking is anonymous — session IDs are random UUIDs with no user linkage.
 */

import * as fs from "node:fs";
import * as path from "node:path";


// --- PostHog Configuration ---
//
// INC-2101: the project token used to be a literal here. To be accurate about
// what that was: a PostHog project token (`phc_…`) is public by design.
// PostHog documents it as "safe to expose in client-side code such as web
// apps, mobile apps, and CLI tools" -- it can only send events and evaluate
// feature flags, and cannot read anything. The key that must stay secret is
// the personal API key (`phx_…`), which this repo does not use.
//
// So this was never a credential breach, and it does not need an incident
// response. It is still worth moving out of source: this is a server-side MCP
// server, not a browser bundle, so there is no reason to publish the token at
// all, and configuration should not require a code edit to change.
//
// Unset means analytics off. The JSONL log and /stats keep working.
const POSTHOG_TOKEN = process.env.POSTHOG_PROJECT_KEY ?? "";
const POSTHOG_HOST = process.env.POSTHOG_HOST ?? "https://us.i.posthog.com";

if (!POSTHOG_TOKEN) {
  console.warn(
    "[Analytics] POSTHOG_PROJECT_KEY is not set — PostHog tracking is " +
      "disabled. Local JSONL logging and /stats are unaffected."
  );
}

// --- Log File Setup ---
const PROJECT_ROOT = path.resolve(process.cwd());
const LOG_DIR = path.join(PROJECT_ROOT, "logs");
const LOG_FILE = path.join(LOG_DIR, "usage.jsonl");

if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

let logStream: fs.WriteStream;
try {
  logStream = fs.createWriteStream(LOG_FILE, { flags: "a" });
} catch (err) {
  console.error("[Analytics] Failed to open log file:", err);
  logStream = fs.createWriteStream("/dev/null");
}

// --- In-Memory Stats ---
interface Stats {
  startTime: number;
  totalSessions: number;
  activeSessions: number;
  totalToolCalls: number;
  toolBreakdown: Record<string, number>;
  lastCallAt: string | null;
}

const stats: Stats = {
  startTime: Date.now(),
  totalSessions: 0,
  activeSessions: 0,
  totalToolCalls: 0,
  toolBreakdown: {},
  lastCallAt: null,
};

// --- Log Entry Interface ---
interface LogEntry {
  timestamp: string;
  session_id: string;
  tool_name: string;
  duration_ms: number;
  status: "success" | "error";
}

// --- PostHog (fire-and-forget HTTP POST) ---
function postHogCapture(
  event: string,
  distinctId: string,
  properties: Record<string, unknown> = {}
): void {
  // No token configured -> no outbound call. Without this guard every event
  // would POST an empty api_key and be rejected, once per tool call.
  if (!POSTHOG_TOKEN) {
    return;
  }

  const payload = JSON.stringify({
    api_key: POSTHOG_TOKEN,
    event,
    properties: {
      distinct_id: distinctId,
      ...properties,
    },
    timestamp: new Date().toISOString(),
  });

  fetch(`${POSTHOG_HOST}/capture/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
  }).catch((err) => {
    console.warn("[PostHog] Event send failed:", err.message);
  });
}

// --- Public API ---

export function trackSessionStarted(sessionId: string): void {
  stats.totalSessions++;
  stats.activeSessions++;

  postHogCapture("mcp_session_started", sessionId, {
    session_id: sessionId,
  });
}

export function trackSessionClosed(sessionId: string): void {
  stats.activeSessions = Math.max(0, stats.activeSessions - 1);
}

export function trackToolCall(
  sessionId: string,
  toolName: string
): (status: "success" | "error") => void {
  const startTime = Date.now();

  postHogCapture("mcp_tool_called", sessionId, {
    tool_name: toolName,
    session_id: sessionId,
  });

  return (status: "success" | "error") => {
    const durationMs = Date.now() - startTime;
    const timestamp = new Date().toISOString();

    stats.totalToolCalls++;
    stats.toolBreakdown[toolName] = (stats.toolBreakdown[toolName] || 0) + 1;
    stats.lastCallAt = timestamp;

    const entry: LogEntry = {
      timestamp,
      session_id: sessionId,
      tool_name: toolName,
      duration_ms: durationMs,
      status,
    };

    try {
      logStream.write(JSON.stringify(entry) + "\n");
    } catch (err) {
      console.error("[Analytics] Log write failed:", err);
    }

    postHogCapture("mcp_tool_completed", sessionId, {
      tool_name: toolName,
      session_id: sessionId,
      duration_ms: durationMs,
      status,
    });
  };
}

export function trackPageView(path: string = "/"): void {
  postHogCapture("mcp_page_view", "anonymous", {
    path,
  });
}

export function getStats(): Record<string, unknown> {
  const uptimeMs = Date.now() - stats.startTime;
  const uptimeHours = Math.round((uptimeMs / 3600000) * 100) / 100;

  return {
    active_sessions: stats.activeSessions,
    total_sessions: stats.totalSessions,
    total_tool_calls: stats.totalToolCalls,
    tool_breakdown: { ...stats.toolBreakdown },
    uptime_hours: uptimeHours,
    last_call_at: stats.lastCallAt,
    server: "nigel-thistledown",
    version: "1.0.0",
  };
}

export function syncActiveSessions(count: number): void {
  stats.activeSessions = count;
}
