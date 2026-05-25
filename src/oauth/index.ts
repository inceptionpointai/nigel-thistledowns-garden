/**
 * OAuth 2.1 Module — Entry Point
 * 
 * Exports all OAuth components and a convenience function
 * to mount everything on an Express app.
 */

import type { Express } from 'express';
import { createMetadataRouter } from './metadata.js';
import { createRegistrationRouter } from './registration.js';
import { createAuthorizeRouter } from './authorize.js';
import { createTokenRouter } from './token.js';
import { initializeStore } from './store.js';

export { requireBearerToken } from './middleware.js';
export { initializeStore } from './store.js';

/**
 * Mount all OAuth routes on the Express app.
 * Call this BEFORE defining protected routes.
 */
export async function mountOAuth(app: Express): Promise<void> {
  // Initialize the persistent store
  await initializeStore();

  // Mount routers — order matters for Express matching
  app.use(createMetadataRouter());
  app.use(createRegistrationRouter());
  app.use(createAuthorizeRouter());
  app.use(createTokenRouter());

  console.log('[OAuth] Routes mounted: metadata, registration, authorize, token');
}
