/**
 * OAuth 2.1 Dynamic Client Registration (RFC 7591)
 * 
 * POST /oauth/register — Claude sends client metadata, we issue a client_id.
 */

import { Router, type Request, type Response } from 'express';
import { registerClient, getClient } from './store.js';
import type { ClientRegistrationRequest, ClientRegistrationResponse } from './types.js';

export function createRegistrationRouter(): Router {
  const router = Router();

  // CORS preflight
  router.options('/oauth/register', (_req, res) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).end();
  });

  router.post('/oauth/register', (req: Request, res: Response) => {
    res.header('Access-Control-Allow-Origin', '*');

    const body = req.body as ClientRegistrationRequest;

    // Validate required fields
    if (!body.redirect_uris || !Array.isArray(body.redirect_uris) || body.redirect_uris.length === 0) {
      res.status(400).json({
        error: 'invalid_client_metadata',
        error_description: 'redirect_uris is required and must be a non-empty array',
      });
      return;
    }

    // Validate each redirect_uri is a valid URL
    for (const uri of body.redirect_uris) {
      try {
        new URL(uri);
      } catch {
        res.status(400).json({
          error: 'invalid_client_metadata',
          error_description: `Invalid redirect_uri: ${uri}`,
        });
        return;
      }
    }

    // Validate auth method
    const authMethod = body.token_endpoint_auth_method || 'none';
    if (!['none', 'client_secret_post'].includes(authMethod)) {
      res.status(400).json({
        error: 'invalid_client_metadata',
        error_description: `Unsupported token_endpoint_auth_method: ${authMethod}. Supported: none, client_secret_post`,
      });
      return;
    }

    // Validate grant types
    const grantTypes = body.grant_types || ['authorization_code', 'refresh_token'];
    const validGrantTypes = ['authorization_code', 'refresh_token'];
    for (const gt of grantTypes) {
      if (!validGrantTypes.includes(gt)) {
        res.status(400).json({
          error: 'invalid_client_metadata',
          error_description: `Unsupported grant_type: ${gt}`,
        });
        return;
      }
    }

    // Validate response types
    const responseTypes = body.response_types || ['code'];
    for (const rt of responseTypes) {
      if (rt !== 'code') {
        res.status(400).json({
          error: 'invalid_client_metadata',
          error_description: `Unsupported response_type: ${rt}. Only "code" is supported.`,
        });
        return;
      }
    }

    // Register the client
    const client = registerClient({
      client_name: body.client_name,
      redirect_uris: body.redirect_uris,
      grant_types: grantTypes,
      response_types: responseTypes,
      token_endpoint_auth_method: authMethod,
      scope: body.scope,
      client_uri: body.client_uri,
      logo_uri: body.logo_uri,
    });

    const response: ClientRegistrationResponse = {
      client_id: client.client_id,
      client_secret: client.client_secret,
      client_name: client.client_name,
      redirect_uris: client.redirect_uris,
      grant_types: client.grant_types,
      response_types: client.response_types,
      token_endpoint_auth_method: client.token_endpoint_auth_method,
      scope: client.scope,
      client_uri: client.client_uri,
      logo_uri: client.logo_uri,
      client_id_issued_at: Math.floor(client.created_at / 1000),
      client_secret_expires_at: client.client_secret ? 0 : undefined, // 0 = does not expire
    };

    // Remove undefined fields
    const cleanResponse = JSON.parse(JSON.stringify(response));

    console.log(`[OAuth] Registered client: ${client.client_id} (${client.client_name || 'unnamed'})`);
    res.status(201).json(cleanResponse);
  });

  return router;
}
