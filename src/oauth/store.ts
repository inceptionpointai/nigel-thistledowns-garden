/**
 * OAuth 2.1 In-Memory Store with File Persistence
 * 
 * Stores clients, authorization codes, access tokens, and refresh tokens.
 * Periodically persists to disk for crash recovery.
 * Automatically prunes expired entries.
 */

import { randomBytes } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  OAuthClient,
  AuthorizationCode,
  AccessToken,
  RefreshToken,
  StoreSnapshot,
} from './types.js';

// --- Timing Constants ---
const CODE_LIFETIME_MS = 10 * 60 * 1000;          // 10 minutes
const ACCESS_TOKEN_LIFETIME_MS = 60 * 60 * 1000;   // 1 hour
const REFRESH_TOKEN_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const PERSIST_INTERVAL_MS = 60 * 1000;              // 1 minute
const PRUNE_INTERVAL_MS = 5 * 60 * 1000;            // 5 minutes

// --- Data directory (configurable via env, defaults to ./data) ---
const DATA_DIR = process.env.OAUTH_DATA_DIR || join(process.cwd(), 'data');
const STORE_FILE = join(DATA_DIR, 'oauth-store.json');

// --- In-Memory Maps ---
const clients = new Map<string, OAuthClient>();
const authCodes = new Map<string, AuthorizationCode>();
const accessTokens = new Map<string, AccessToken>();
const refreshTokens = new Map<string, RefreshToken>();

// --- Token Generation ---
function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex');
}

function generateClientId(): string {
  return `nigel_${randomBytes(16).toString('hex')}`;
}

function generateClientSecret(): string {
  return `ns_${randomBytes(32).toString('hex')}`;
}

// =============================================
// Client Registration
// =============================================

export function registerClient(params: {
  client_name?: string;
  redirect_uris: string[];
  grant_types?: string[];
  response_types?: string[];
  token_endpoint_auth_method?: string;
  scope?: string;
  client_uri?: string;
  logo_uri?: string;
}): OAuthClient {
  const client_id = generateClientId();
  const authMethod = params.token_endpoint_auth_method || 'none';
  const client_secret = authMethod === 'client_secret_post' ? generateClientSecret() : undefined;

  const client: OAuthClient = {
    client_id,
    client_secret,
    client_name: params.client_name,
    redirect_uris: params.redirect_uris,
    grant_types: params.grant_types || ['authorization_code', 'refresh_token'],
    response_types: params.response_types || ['code'],
    token_endpoint_auth_method: authMethod,
    scope: params.scope || 'mcp:tools',
    client_uri: params.client_uri,
    logo_uri: params.logo_uri,
    created_at: Date.now(),
  };

  clients.set(client_id, client);
  return client;
}

export function getClient(client_id: string): OAuthClient | undefined {
  return clients.get(client_id);
}

// =============================================
// Authorization Codes
// =============================================

export function createAuthorizationCode(params: {
  client_id: string;
  redirect_uri: string;
  scope: string;
  code_challenge: string;
  code_challenge_method: string;
  state?: string;
}): AuthorizationCode {
  const code = generateToken(32);
  const now = Date.now();

  const authCode: AuthorizationCode = {
    code,
    client_id: params.client_id,
    redirect_uri: params.redirect_uri,
    scope: params.scope,
    code_challenge: params.code_challenge,
    code_challenge_method: params.code_challenge_method,
    state: params.state,
    created_at: now,
    expires_at: now + CODE_LIFETIME_MS,
    used: false,
  };

  authCodes.set(code, authCode);
  return authCode;
}

export function consumeAuthorizationCode(code: string): AuthorizationCode | undefined {
  const authCode = authCodes.get(code);
  if (!authCode) return undefined;
  if (authCode.used) return undefined;
  if (Date.now() > authCode.expires_at) {
    authCodes.delete(code);
    return undefined;
  }

  // Mark as used (single-use)
  authCode.used = true;
  return authCode;
}

// =============================================
// Access Tokens
// =============================================

export function createAccessToken(params: {
  client_id: string;
  scope: string;
}): { accessToken: AccessToken; refreshToken: RefreshToken } {
  const now = Date.now();

  const accessToken: AccessToken = {
    token: generateToken(32),
    client_id: params.client_id,
    scope: params.scope,
    created_at: now,
    expires_at: now + ACCESS_TOKEN_LIFETIME_MS,
    revoked: false,
  };

  const refreshToken: RefreshToken = {
    token: generateToken(48),
    client_id: params.client_id,
    scope: params.scope,
    access_token: accessToken.token,
    created_at: now,
    expires_at: now + REFRESH_TOKEN_LIFETIME_MS,
    revoked: false,
  };

  accessTokens.set(accessToken.token, accessToken);
  refreshTokens.set(refreshToken.token, refreshToken);

  return { accessToken, refreshToken };
}

export function validateAccessToken(token: string): AccessToken | undefined {
  const accessToken = accessTokens.get(token);
  if (!accessToken) return undefined;
  if (accessToken.revoked) return undefined;
  if (Date.now() > accessToken.expires_at) {
    accessTokens.delete(token);
    return undefined;
  }
  return accessToken;
}

// =============================================
// Refresh Tokens
// =============================================

export function consumeRefreshToken(token: string): RefreshToken | undefined {
  const refreshToken = refreshTokens.get(token);
  if (!refreshToken) return undefined;
  if (refreshToken.revoked) return undefined;
  if (Date.now() > refreshToken.expires_at) {
    refreshTokens.delete(token);
    return undefined;
  }

  // Revoke old refresh token (rotation)
  refreshToken.revoked = true;

  // Also revoke the old access token
  const oldAccess = accessTokens.get(refreshToken.access_token);
  if (oldAccess) {
    oldAccess.revoked = true;
  }

  return refreshToken;
}

// =============================================
// Persistence
// =============================================

function toSnapshot(): StoreSnapshot {
  return {
    clients: Object.fromEntries(clients),
    authorization_codes: Object.fromEntries(authCodes),
    access_tokens: Object.fromEntries(accessTokens),
    refresh_tokens: Object.fromEntries(refreshTokens),
    saved_at: new Date().toISOString(),
  };
}

function fromSnapshot(snapshot: StoreSnapshot): void {
  clients.clear();
  authCodes.clear();
  accessTokens.clear();
  refreshTokens.clear();

  for (const [k, v] of Object.entries(snapshot.clients)) {
    clients.set(k, v);
  }
  for (const [k, v] of Object.entries(snapshot.authorization_codes)) {
    authCodes.set(k, v);
  }
  for (const [k, v] of Object.entries(snapshot.access_tokens)) {
    accessTokens.set(k, v);
  }
  for (const [k, v] of Object.entries(snapshot.refresh_tokens)) {
    refreshTokens.set(k, v);
  }
}

async function persistToDisk(): Promise<void> {
  try {
    await mkdir(DATA_DIR, { recursive: true });
    const snapshot = toSnapshot();
    await writeFile(STORE_FILE, JSON.stringify(snapshot, null, 2), 'utf-8');
  } catch (err) {
    console.error('[OAuth Store] Failed to persist:', err);
  }
}

async function loadFromDisk(): Promise<void> {
  try {
    const data = await readFile(STORE_FILE, 'utf-8');
    const snapshot: StoreSnapshot = JSON.parse(data);
    fromSnapshot(snapshot);
    console.log(`[OAuth Store] Loaded from disk: ${clients.size} clients, ${accessTokens.size} tokens`);
  } catch (err: any) {
    if (err.code === 'ENOENT') {
      console.log('[OAuth Store] No persisted data found, starting fresh');
    } else {
      console.error('[OAuth Store] Failed to load from disk:', err);
    }
  }
}

// --- Prune expired entries ---
function pruneExpired(): void {
  const now = Date.now();
  let pruned = 0;

  for (const [k, v] of authCodes) {
    if (now > v.expires_at || v.used) {
      authCodes.delete(k);
      pruned++;
    }
  }
  for (const [k, v] of accessTokens) {
    if (now > v.expires_at || v.revoked) {
      accessTokens.delete(k);
      pruned++;
    }
  }
  for (const [k, v] of refreshTokens) {
    if (now > v.expires_at || v.revoked) {
      refreshTokens.delete(k);
      pruned++;
    }
  }

  if (pruned > 0) {
    console.log(`[OAuth Store] Pruned ${pruned} expired entries`);
  }
}

// =============================================
// Initialization
// =============================================

let initialized = false;

export async function initializeStore(): Promise<void> {
  if (initialized) return;
  initialized = true;

  await loadFromDisk();

  // Periodic persistence
  setInterval(() => {
    persistToDisk().catch(console.error);
  }, PERSIST_INTERVAL_MS);

  // Periodic pruning
  setInterval(pruneExpired, PRUNE_INTERVAL_MS);

  console.log('[OAuth Store] Initialized');
}

// Export timing constants for use in token responses
export const ACCESS_TOKEN_LIFETIME_SECONDS = ACCESS_TOKEN_LIFETIME_MS / 1000;
