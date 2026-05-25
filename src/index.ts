/**
 * Nigel Thistledown MCP Server — Entry Point
 * 
 * Streamable HTTP transport for remote MCP access.
 * OAuth 2.1 with PKCE protects the MCP endpoints.
 * Health check at GET /health (public), MCP endpoint at POST /mcp (protected).
 * Stats at GET /stats (public).
 * 
 * Each session gets its own McpServer + Transport pair.
 * All tool calls are tracked via analytics (JSONL logging, PostHog, in-memory stats).
 */

import 'dotenv/config';
import express from 'express';
import { createMcpServer } from './server.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { randomUUID } from 'node:crypto';
import { mountOAuth, requireBearerToken } from './oauth/index.js';
import {
  trackSessionStarted,
  trackSessionClosed,

  getStats,
  syncActiveSessions,
} from './analytics.js';

const PORT = parseInt(process.env.PORT || '19200', 10);

const app = express();

// URL-encoded body parsing for OAuth authorize POST (form submission)
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Store server+transport pairs by session ID
interface Session {
  server: ReturnType<typeof createMcpServer>;
  transport: StreamableHTTPServerTransport;
}
const sessions = new Map<string, Session>();


async function main(): Promise<void> {
  // --- Mount OAuth routes (metadata, registration, authorize, token) ---
  await mountOAuth(app);

  // --- Health Check (public — no auth) ---
  app.get('/health', (_req, res) => {
    res.json({
      status: 'healthy',
      server: 'nigel-thistledown',
      version: '1.0.0',
      description: 'Nigel Thistledown MCP Server — gardening expertise via Model Context Protocol',
      tools: [
        'garden_plan', 'seasonal_advice', 'plant_care', 'plant_identify', 'content_research',
        'garden_calendar', 'companion_planting', 'pest_diagnosis', 'harvest_guide', 'soil_advice',
        'nigel_voice', 'podcast_search'
      ],
      activeSessions: sessions.size,
      timestamp: new Date().toISOString(),
    });
  });

  // --- Stats Endpoint (public — no auth) ---
  app.get('/stats', (_req, res) => {
    // Sync active session count from the actual session map
    syncActiveSessions(sessions.size);
    res.json(getStats());
  });

  // --- MCP Endpoints (protected with Bearer token) ---
  app.post('/mcp', requireBearerToken, async (req, res) => {
    try {
      // Check for existing session
      const sessionId = req.headers['mcp-session-id'] as string | undefined;
      let transport: StreamableHTTPServerTransport;

      if (sessionId && sessions.has(sessionId)) {
        // Reuse existing session
        transport = sessions.get(sessionId)!.transport;
      } else if (!sessionId && isInitializeRequest(req.body)) {
        // New session — create a fresh server + transport pair
        const newSessionId = randomUUID();

        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => newSessionId,
        });

        const server = createMcpServer({
          sessionId: newSessionId,
        });
        sessions.set(newSessionId, { server, transport });

        // Track session start
        trackSessionStarted(newSessionId);

        // Clean up on close
        transport.onclose = () => {
          sessions.delete(newSessionId);
          trackSessionClosed(newSessionId);
          console.log(`Session ${newSessionId} closed (${sessions.size} active)`);
        };

        // Connect this server to this transport
        await server.connect(transport);
        console.log(`New MCP session: ${newSessionId} (${sessions.size} active)`);
      } else {
        res.status(400).json({
          jsonrpc: '2.0',
          error: {
            code: -32000,
            message: 'Bad Request: No valid session ID provided and request is not an initialization request.',
          },
          id: null,
        });
        return;
      }

      // Handle the request through the transport
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error('MCP request error:', error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal server error',
          },
          id: null,
        });
      }
    }
  });

  // --- MCP Endpoint (GET) — SSE stream for server-to-client notifications ---
  app.get('/mcp', requireBearerToken, async (req, res) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;

    if (!sessionId || !sessions.has(sessionId)) {
      res.status(400).json({
        jsonrpc: '2.0',
        error: {
          code: -32000,
          message: 'Bad Request: Invalid or missing session ID.',
        },
        id: null,
      });
      return;
    }

    const transport = sessions.get(sessionId)!.transport;
    await transport.handleRequest(req, res);
  });

  // --- MCP Endpoint (DELETE) — session termination ---
  app.delete('/mcp', requireBearerToken, async (req, res) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;

    if (!sessionId || !sessions.has(sessionId)) {
      res.status(400).json({
        jsonrpc: '2.0',
        error: {
          code: -32000,
          message: 'Bad Request: Invalid or missing session ID.',
        },
        id: null,
      });
      return;
    }

    const transport = sessions.get(sessionId)!.transport;
    await transport.handleRequest(req, res);
  });

  // --- Start Server ---
  app.listen(PORT, () => {
    console.log(`
🌿 Nigel Thistledown MCP Server (OAuth 2.1)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Health:    http://localhost:${PORT}/health
  Stats:     http://localhost:${PORT}/stats
  MCP:       http://localhost:${PORT}/mcp (protected)
  OAuth:     http://localhost:${PORT}/oauth/authorize
  Register:  http://localhost:${PORT}/oauth/register
  Token:     http://localhost:${PORT}/oauth/token
  Port:      ${PORT}
  Analytics: JSONL logging + PostHog tracking enabled
  
  "Right, let's get you sorted!" — Nigel
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    `);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
