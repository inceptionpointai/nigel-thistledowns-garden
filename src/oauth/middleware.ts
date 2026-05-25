/**
 * OAuth 2.1 Bearer Token Middleware
 * 
 * Protects MCP endpoints with Bearer token validation.
 * Returns 401 with RFC-compliant WWW-Authenticate header on failure.
 */

import type { Request, Response, NextFunction } from 'express';
import { validateAccessToken } from './store.js';

const BASE_URL = process.env.BASE_URL || 'https://mcp.inceptionpoint.ai';
const RESOURCE_METADATA_URL = `${BASE_URL}/.well-known/oauth-protected-resource`;

/**
 * Express middleware that requires a valid Bearer token.
 * Attaches `req.oauthToken` on success for downstream use.
 */
export function requireBearerToken(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    unauthorized(res, 'Missing or invalid Authorization header');
    return;
  }

  const token = authHeader.slice(7); // Strip "Bearer "

  if (!token) {
    unauthorized(res, 'Empty bearer token');
    return;
  }

  const accessToken = validateAccessToken(token);
  if (!accessToken) {
    unauthorized(res, 'Invalid or expired access token');
    return;
  }

  // Attach token info to request for downstream use
  (req as any).oauthToken = accessToken;
  next();
}

function unauthorized(res: Response, description: string): void {
  res.setHeader(
    'WWW-Authenticate',
    `Bearer resource_metadata="${RESOURCE_METADATA_URL}"`
  );
  res.status(401).json({
    jsonrpc: '2.0',
    error: {
      code: -32001,
      message: description,
    },
    id: null,
  });
}
