/**
 * OAuth 2.1 Metadata Endpoints
 * 
 * - /.well-known/oauth-protected-resource (RFC 9728)
 * - /.well-known/oauth-authorization-server (RFC 8414)
 */

import { Router, type Request, type Response } from 'express';
import type { ProtectedResourceMetadata, AuthorizationServerMetadata } from './types.js';

const BASE_URL = process.env.BASE_URL || 'https://mcp.inceptionpoint.ai';

const protectedResourceMetadata: ProtectedResourceMetadata = {
  resource: BASE_URL,
  authorization_servers: [BASE_URL],
  scopes_supported: ['mcp:tools'],
  bearer_methods_supported: ['header'],
};

const authorizationServerMetadata: AuthorizationServerMetadata = {
  issuer: BASE_URL,
  authorization_endpoint: `${BASE_URL}/oauth/authorize`,
  token_endpoint: `${BASE_URL}/oauth/token`,
  registration_endpoint: `${BASE_URL}/oauth/register`,
  response_types_supported: ['code'],
  grant_types_supported: ['authorization_code', 'refresh_token'],
  token_endpoint_auth_methods_supported: ['none', 'client_secret_post'],
  code_challenge_methods_supported: ['S256'],
  scopes_supported: ['mcp:tools'],
};

export function createMetadataRouter(): Router {
  const router = Router();

  // CORS headers for well-known endpoints
  const corsHeaders = (_req: Request, res: Response, next: () => void) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    res.header('Cache-Control', 'public, max-age=3600');
    next();
  };

  router.use('/.well-known', corsHeaders);

  router.options('/.well-known/oauth-protected-resource', (_req, res) => {
    res.status(204).end();
  });

  router.options('/.well-known/oauth-authorization-server', (_req, res) => {
    res.status(204).end();
  });

  router.get('/.well-known/oauth-protected-resource', (_req, res) => {
    res.json(protectedResourceMetadata);
  });

  router.get('/.well-known/oauth-authorization-server', (_req, res) => {
    res.json(authorizationServerMetadata);
  });

  return router;
}
