/**
 * OAuth 2.1 Type Definitions for Nigel MCP Server
 */

export interface OAuthClient {
  client_id: string;
  client_secret?: string;
  client_name?: string;
  redirect_uris: string[];
  grant_types: string[];
  response_types: string[];
  token_endpoint_auth_method: string;
  scope?: string;
  client_uri?: string;
  logo_uri?: string;
  created_at: number;
}

export interface AuthorizationCode {
  code: string;
  client_id: string;
  redirect_uri: string;
  scope: string;
  code_challenge: string;
  code_challenge_method: string;
  state?: string;
  created_at: number;
  expires_at: number;
  used: boolean;
}

export interface AccessToken {
  token: string;
  client_id: string;
  scope: string;
  created_at: number;
  expires_at: number;
  revoked: boolean;
}

export interface RefreshToken {
  token: string;
  client_id: string;
  scope: string;
  access_token: string;
  created_at: number;
  expires_at: number;
  revoked: boolean;
}

export interface ClientRegistrationRequest {
  client_name?: string;
  redirect_uris: string[];
  grant_types?: string[];
  response_types?: string[];
  token_endpoint_auth_method?: string;
  scope?: string;
  client_uri?: string;
  logo_uri?: string;
}

export interface ClientRegistrationResponse {
  client_id: string;
  client_secret?: string;
  client_name?: string;
  redirect_uris: string[];
  grant_types: string[];
  response_types: string[];
  token_endpoint_auth_method: string;
  scope?: string;
  client_uri?: string;
  logo_uri?: string;
  client_id_issued_at: number;
  client_secret_expires_at?: number;
}

export interface TokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
  scope: string;
}

export interface TokenErrorResponse {
  error: string;
  error_description?: string;
}

export interface ProtectedResourceMetadata {
  resource: string;
  authorization_servers: string[];
  scopes_supported: string[];
  bearer_methods_supported: string[];
}

export interface AuthorizationServerMetadata {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint: string;
  response_types_supported: string[];
  grant_types_supported: string[];
  token_endpoint_auth_methods_supported: string[];
  code_challenge_methods_supported: string[];
  scopes_supported: string[];
}

/** Serializable store snapshot for file persistence */
export interface StoreSnapshot {
  clients: Record<string, OAuthClient>;
  authorization_codes: Record<string, AuthorizationCode>;
  access_tokens: Record<string, AccessToken>;
  refresh_tokens: Record<string, RefreshToken>;
  saved_at: string;
}
