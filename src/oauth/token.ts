/**
 * OAuth 2.1 Token Endpoint
 * 
 * POST /oauth/token — Exchange auth code for tokens, or refresh.
 * Supports:
 *   - grant_type=authorization_code (with PKCE code_verifier)
 *   - grant_type=refresh_token
 */

import { createHash } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import {
  getClient,
  consumeAuthorizationCode,
  createAccessToken,
  consumeRefreshToken,
  ACCESS_TOKEN_LIFETIME_SECONDS,
} from './store.js';
import type { TokenResponse, TokenErrorResponse } from './types.js';

export function createTokenRouter(): Router {
  const router = Router();

  // CORS for token endpoint — needed for browser-based clients
  router.options('/oauth/token', (_req, res) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).end();
  });

  router.post('/oauth/token', (req: Request, res: Response) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Cache-Control', 'no-store');
    res.header('Pragma', 'no-cache');

    const { grant_type } = req.body;

    if (grant_type === 'authorization_code') {
      handleAuthorizationCode(req, res);
    } else if (grant_type === 'refresh_token') {
      handleRefreshToken(req, res);
    } else {
      tokenError(res, 400, 'unsupported_grant_type', `Unsupported grant_type: ${grant_type}`);
    }
  });

  return router;
}

// =============================================
// Authorization Code Exchange
// =============================================

function handleAuthorizationCode(req: Request, res: Response): void {
  const { code, redirect_uri, client_id, code_verifier, client_secret } = req.body;

  // Validate required fields
  if (!code || !redirect_uri || !client_id || !code_verifier) {
    tokenError(res, 400, 'invalid_request', 'Missing required parameters: code, redirect_uri, client_id, code_verifier');
    return;
  }

  // Validate client
  const client = getClient(client_id);
  if (!client) {
    tokenError(res, 401, 'invalid_client', 'Unknown client_id');
    return;
  }

  // Validate client_secret if method requires it
  if (client.token_endpoint_auth_method === 'client_secret_post') {
    if (client.client_secret && client.client_secret !== client_secret) {
      tokenError(res, 401, 'invalid_client', 'Invalid client credentials');
      return;
    }
  }

  // Consume the authorization code (single use)
  const authCode = consumeAuthorizationCode(code);
  if (!authCode) {
    tokenError(res, 400, 'invalid_grant', 'Invalid, expired, or already used authorization code');
    return;
  }

  // Validate client_id matches the code
  if (authCode.client_id !== client_id) {
    tokenError(res, 400, 'invalid_grant', 'client_id does not match the authorization code');
    return;
  }

  // Validate redirect_uri matches the code
  if (authCode.redirect_uri !== redirect_uri) {
    tokenError(res, 400, 'invalid_grant', 'redirect_uri does not match the authorization code');
    return;
  }

  // PKCE verification: SHA-256(code_verifier) must equal code_challenge
  const computedChallenge = base64UrlEncode(
    createHash('sha256').update(code_verifier).digest()
  );

  if (computedChallenge !== authCode.code_challenge) {
    tokenError(res, 400, 'invalid_grant', 'PKCE code_verifier does not match code_challenge');
    return;
  }

  // Issue tokens
  const { accessToken, refreshToken } = createAccessToken({
    client_id,
    scope: authCode.scope,
  });

  console.log(`[OAuth] Tokens issued for client: ${client_id}`);

  const response: TokenResponse = {
    access_token: accessToken.token,
    token_type: 'Bearer',
    expires_in: ACCESS_TOKEN_LIFETIME_SECONDS,
    refresh_token: refreshToken.token,
    scope: authCode.scope,
  };

  res.json(response);
}

// =============================================
// Refresh Token Exchange
// =============================================

function handleRefreshToken(req: Request, res: Response): void {
  const { refresh_token, client_id, client_secret, scope } = req.body;

  if (!refresh_token || !client_id) {
    tokenError(res, 400, 'invalid_request', 'Missing required parameters: refresh_token, client_id');
    return;
  }

  // Validate client
  const client = getClient(client_id);
  if (!client) {
    tokenError(res, 401, 'invalid_client', 'Unknown client_id');
    return;
  }

  // Validate client_secret if needed
  if (client.token_endpoint_auth_method === 'client_secret_post') {
    if (client.client_secret && client.client_secret !== client_secret) {
      tokenError(res, 401, 'invalid_client', 'Invalid client credentials');
      return;
    }
  }

  // Consume refresh token (rotation: old token is revoked, new pair issued)
  const oldRefresh = consumeRefreshToken(refresh_token);
  if (!oldRefresh) {
    tokenError(res, 400, 'invalid_grant', 'Invalid, expired, or already revoked refresh token');
    return;
  }

  // Validate client_id matches
  if (oldRefresh.client_id !== client_id) {
    tokenError(res, 400, 'invalid_grant', 'client_id does not match the refresh token');
    return;
  }

  // Use the same or narrower scope
  const tokenScope = scope || oldRefresh.scope;

  // Issue new token pair
  const { accessToken, refreshToken: newRefreshToken } = createAccessToken({
    client_id,
    scope: tokenScope,
  });

  console.log(`[OAuth] Tokens refreshed for client: ${client_id}`);

  const response: TokenResponse = {
    access_token: accessToken.token,
    token_type: 'Bearer',
    expires_in: ACCESS_TOKEN_LIFETIME_SECONDS,
    refresh_token: newRefreshToken.token,
    scope: tokenScope,
  };

  res.json(response);
}

// =============================================
// Helpers
// =============================================

function tokenError(res: Response, status: number, error: string, description: string): void {
  const body: TokenErrorResponse = { error, error_description: description };
  res.status(status).json(body);
}

function base64UrlEncode(buffer: Buffer): string {
  return buffer
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
