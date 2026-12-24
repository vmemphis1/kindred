export interface WorkerEnv {
  AI: Ai;
  ASSETS: Fetcher;
  PRONUNCIATIONS?: KVNamespace;
  DB?: D1Database;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  RP_ID?: string;
  RP_ORIGIN?: string;
  /** Workers rate limiter for the passkey endpoints, which anyone can call without signing in. */
  AUTH_LIMITER?: RateLimit;
  /** Workers rate limiter for changes to blind partner sessions, which also need no sign-in. */
  PARTNER_LIMITER?: RateLimit;
}

export interface UserRow {
  id: string;
  display_name: string;
  email: string | null;
  google_sub: string | null;
  created_at: number;
  updated_at: number;
}

export interface PasskeyRow {
  id: string;
  user_id: string;
  public_key: string;
  counter: number;
  transports: string;
  device_type: string;
  backed_up: number;
  label: string;
  created_at: number;
  last_used_at: number | null;
}

export interface SessionWithUserRow {
  session_id: string;
  expires_at: number;
  user_id: string;
  display_name: string;
  email: string | null;
  google_sub: string | null;
  user_created_at: number;
  user_updated_at: number;
}

export interface PartnerSessionRow {
  host_token_hash: string;
  guest_token_hash: string | null;
  host_picks: string;
  guest_picks: string;
  expires_at: number;
}
