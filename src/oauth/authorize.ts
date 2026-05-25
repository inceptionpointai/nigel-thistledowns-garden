/**
 * OAuth 2.1 Authorization Endpoint
 * 
 * GET /oauth/authorize — Shows consent page
 * POST /oauth/authorize — Processes approval, redirects with auth code
 */

import { Router, type Request, type Response } from 'express';
import { getClient, createAuthorizationCode } from './store.js';

export function createAuthorizeRouter(): Router {
  const router = Router();

  // --- GET: Show consent page ---
  router.get('/oauth/authorize', (req: Request, res: Response) => {
    const {
      response_type,
      client_id,
      redirect_uri,
      state,
      scope,
      code_challenge,
      code_challenge_method,
    } = req.query as Record<string, string>;

    // Validate required parameters
    if (response_type !== 'code') {
      res.status(400).send(errorPage('Invalid Request', 'Only response_type=code is supported.'));
      return;
    }

    if (!client_id) {
      res.status(400).send(errorPage('Invalid Request', 'client_id is required.'));
      return;
    }

    if (!redirect_uri) {
      res.status(400).send(errorPage('Invalid Request', 'redirect_uri is required.'));
      return;
    }

    if (!code_challenge || code_challenge_method !== 'S256') {
      res.status(400).send(errorPage('Invalid Request', 'PKCE with S256 code_challenge is required.'));
      return;
    }

    // Look up the client
    const client = getClient(client_id);
    if (!client) {
      res.status(400).send(errorPage('Unknown Client', `Client "${client_id}" is not registered. Please register first.`));
      return;
    }

    // Validate redirect_uri matches registration
    if (!client.redirect_uris.includes(redirect_uri)) {
      res.status(400).send(errorPage('Invalid Redirect URI', 'The redirect_uri does not match any registered URIs for this client.'));
      return;
    }

    // Show consent page
    res.send(consentPage({
      client_id,
      client_name: client.client_name || client_id,
      redirect_uri,
      state: state || '',
      scope: scope || 'mcp:tools',
      code_challenge,
      code_challenge_method: code_challenge_method || 'S256',
    }));
  });

  // --- POST: Process approval ---
  router.post('/oauth/authorize', (req: Request, res: Response) => {
    const {
      action,
      client_id,
      redirect_uri,
      state,
      scope,
      code_challenge,
      code_challenge_method,
    } = req.body as Record<string, string>;

    // If user denied
    if (action !== 'approve') {
      const redirectUrl = new URL(redirect_uri);
      redirectUrl.searchParams.set('error', 'access_denied');
      redirectUrl.searchParams.set('error_description', 'The user denied the authorization request');
      if (state) redirectUrl.searchParams.set('state', state);
      res.redirect(302, redirectUrl.toString());
      return;
    }

    // Validate client still exists
    const client = getClient(client_id);
    if (!client) {
      res.status(400).send(errorPage('Error', 'Client no longer exists.'));
      return;
    }

    // Validate redirect_uri
    if (!client.redirect_uris.includes(redirect_uri)) {
      res.status(400).send(errorPage('Error', 'Invalid redirect URI.'));
      return;
    }

    // Create authorization code
    const authCode = createAuthorizationCode({
      client_id,
      redirect_uri,
      scope: scope || 'mcp:tools',
      code_challenge,
      code_challenge_method: code_challenge_method || 'S256',
      state,
    });

    console.log(`[OAuth] Authorization code issued for client: ${client_id}`);

    // Redirect back with code
    const redirectUrl = new URL(redirect_uri);
    redirectUrl.searchParams.set('code', authCode.code);
    if (state) redirectUrl.searchParams.set('state', state);
    res.redirect(302, redirectUrl.toString());
  });

  return router;
}

// =============================================
// HTML Templates
// =============================================

function consentPage(params: {
  client_id: string;
  client_name: string;
  redirect_uri: string;
  state: string;
  scope: string;
  code_challenge: string;
  code_challenge_method: string;
}): string {
  const scopeDescriptions: Record<string, string> = {
    'mcp:tools': 'Access gardening tools (garden plans, plant care, seasonal advice, content research)',
  };

  const scopes = params.scope.split(' ').filter(Boolean);
  const scopeList = scopes
    .map(s => `<li>${escapeHtml(scopeDescriptions[s] || s)}</li>`)
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Connect to Nigel's Potting Shed</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background: linear-gradient(135deg, #f5f7f0 0%, #e8ede0 50%, #dce4d0 100%);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .card {
      background: #ffffff;
      border-radius: 16px;
      box-shadow: 0 4px 24px rgba(0, 0, 0, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04);
      max-width: 440px;
      width: 100%;
      overflow: hidden;
    }
    .header {
      background: linear-gradient(135deg, #2d5016 0%, #3a6b1e 50%, #4a7c28 100%);
      padding: 32px 32px 28px;
      text-align: center;
      color: white;
    }
    .header .icon {
      font-size: 48px;
      margin-bottom: 12px;
      display: block;
    }
    .header h1 {
      font-size: 22px;
      font-weight: 600;
      margin-bottom: 6px;
    }
    .header p {
      font-size: 14px;
      opacity: 0.85;
      line-height: 1.4;
    }
    .body {
      padding: 28px 32px;
    }
    .client-info {
      background: #f8faf5;
      border: 1px solid #e2e8d6;
      border-radius: 10px;
      padding: 16px;
      margin-bottom: 20px;
    }
    .client-info .label {
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #6b7c5a;
      margin-bottom: 4px;
      font-weight: 600;
    }
    .client-info .name {
      font-size: 16px;
      font-weight: 600;
      color: #2d3b1e;
    }
    .permissions h3 {
      font-size: 14px;
      color: #4a5c38;
      margin-bottom: 10px;
      font-weight: 600;
    }
    .permissions ul {
      list-style: none;
      padding: 0;
    }
    .permissions li {
      font-size: 14px;
      color: #3d4f2e;
      padding: 8px 0 8px 28px;
      position: relative;
      line-height: 1.4;
      border-bottom: 1px solid #f0f2ec;
    }
    .permissions li:last-child {
      border-bottom: none;
    }
    .permissions li::before {
      content: '🌱';
      position: absolute;
      left: 0;
      top: 8px;
    }
    .actions {
      display: flex;
      gap: 12px;
      margin-top: 24px;
    }
    .btn {
      flex: 1;
      padding: 12px 20px;
      border-radius: 10px;
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;
      border: none;
      transition: all 0.15s ease;
    }
    .btn-approve {
      background: #3a6b1e;
      color: white;
    }
    .btn-approve:hover {
      background: #2d5016;
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(45, 80, 22, 0.3);
    }
    .btn-deny {
      background: #f5f5f5;
      color: #666;
    }
    .btn-deny:hover {
      background: #e8e8e8;
    }
    .footer {
      padding: 16px 32px;
      background: #fafbf8;
      border-top: 1px solid #eef0ea;
      text-align: center;
    }
    .footer p {
      font-size: 12px;
      color: #8a9674;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <span class="icon">🌿</span>
      <h1>Nigel's Potting Shed</h1>
      <p>An application wants to connect to Nigel Thistledown's gardening tools</p>
    </div>
    <div class="body">
      <div class="client-info">
        <div class="label">Application</div>
        <div class="name">${escapeHtml(params.client_name)}</div>
      </div>
      <div class="permissions">
        <h3>This will allow the application to:</h3>
        <ul>
          ${scopeList}
        </ul>
      </div>
      <div class="actions">
        <form method="POST" action="/oauth/authorize" style="display:contents">
          <input type="hidden" name="action" value="deny">
          <input type="hidden" name="client_id" value="${escapeHtml(params.client_id)}">
          <input type="hidden" name="redirect_uri" value="${escapeHtml(params.redirect_uri)}">
          <input type="hidden" name="state" value="${escapeHtml(params.state)}">
          <input type="hidden" name="scope" value="${escapeHtml(params.scope)}">
          <input type="hidden" name="code_challenge" value="${escapeHtml(params.code_challenge)}">
          <input type="hidden" name="code_challenge_method" value="${escapeHtml(params.code_challenge_method)}">
          <button type="submit" class="btn btn-deny">Deny</button>
        </form>
        <form method="POST" action="/oauth/authorize" style="display:contents">
          <input type="hidden" name="action" value="approve">
          <input type="hidden" name="client_id" value="${escapeHtml(params.client_id)}">
          <input type="hidden" name="redirect_uri" value="${escapeHtml(params.redirect_uri)}">
          <input type="hidden" name="state" value="${escapeHtml(params.state)}">
          <input type="hidden" name="scope" value="${escapeHtml(params.scope)}">
          <input type="hidden" name="code_challenge" value="${escapeHtml(params.code_challenge)}">
          <input type="hidden" name="code_challenge_method" value="${escapeHtml(params.code_challenge_method)}">
          <button type="submit" class="btn btn-approve">Allow Access</button>
        </form>
      </div>
    </div>
    <div class="footer">
      <p>🌻 Nigel Thistledown's Potting Shed<br>Powered by Inception Point AI</p>
    </div>
  </div>
</body>
</html>`;
}

function errorPage(title: string, message: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Error — Nigel's Potting Shed</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: linear-gradient(135deg, #f5f7f0 0%, #e8ede0 100%);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .card {
      background: white;
      border-radius: 16px;
      box-shadow: 0 4px 24px rgba(0,0,0,0.08);
      max-width: 440px;
      width: 100%;
      padding: 40px 32px;
      text-align: center;
    }
    .icon { font-size: 48px; margin-bottom: 16px; }
    h1 { font-size: 20px; color: #8b2500; margin-bottom: 12px; }
    p { font-size: 14px; color: #666; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">🥀</div>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(message)}</p>
  </div>
</body>
</html>`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
