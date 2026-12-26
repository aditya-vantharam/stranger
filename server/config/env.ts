import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const DEFAULT_STUN_URLS = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
];

const STUN_URI_REGEX = /^stuns?:[^\s]+$/i;
const TURN_URI_REGEX = /^turns?:[^\s]+$/i;
const MONGO_URI_REGEX = /^mongodb(\+srv)?:\/\/.+/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseList(raw: string | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function resolveStunUrls(raw: string | undefined): { urls: string[]; warnings: string[] } {
  const warnings: string[] = [];
  const parsed = parseList(raw);
  if (parsed.length === 0) {
    return { urls: DEFAULT_STUN_URLS, warnings };
  }
  const valid = parsed.filter((u) => STUN_URI_REGEX.test(u));
  const invalidCount = parsed.length - valid.length;
  if (invalidCount > 0) {
    warnings.push(
      `STUN_URLS contained ${invalidCount} invalid entr${invalidCount === 1 ? 'y' : 'ies'} (expected stun: or stuns: URI).`
    );
  }
  if (valid.length === 0) {
    warnings.push('No valid STUN_URLS remained; falling back to default public STUN servers.');
    return { urls: DEFAULT_STUN_URLS, warnings };
  }
  return { urls: valid, warnings };
}

function resolveTurnConfig(
  rawUrl: string | undefined,
  rawUser: string | undefined,
  rawCred: string | undefined
): {
  urls: string[];
  username: string;
  credential: string;
  enabled: boolean;
  warnings: string[];
} {
  const warnings: string[] = [];
  const parsedUrls = parseList(rawUrl);
  const username = (rawUser ?? '').trim();
  const credential = (rawCred ?? '').trim();
  const anySet = parsedUrls.length > 0 || Boolean(username) || Boolean(credential);

  if (!anySet) {
    return { urls: [], username: '', credential: '', enabled: false, warnings };
  }

  const validUrls = parsedUrls.filter((u) => TURN_URI_REGEX.test(u));
  if (parsedUrls.length > 0 && validUrls.length !== parsedUrls.length) {
    warnings.push(
      'TURN_URL contains invalid entries (expected turn: or turns: URI). Invalid entries were ignored.'
    );
  }

  if (validUrls.length === 0 || !username || !credential) {
    warnings.push(
      'TURN configuration is incomplete. Set TURN_URL, TURN_USERNAME, and TURN_CREDENTIAL together to enable TURN relaying.'
    );
    return { urls: [], username: '', credential: '', enabled: false, warnings };
  }

  return { urls: validUrls, username, credential, enabled: true, warnings };
}

const rawPort = Number(process.env.PORT ?? 3000);
const rawMongoUri = (process.env.MONGODB_URI ?? '').trim();
const rawAdminEmail = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
const rawAdminPassword = (process.env.ADMIN_PASSWORD ?? '').trim();
const stunResult = resolveStunUrls(process.env.STUN_URLS);
const turnResult = resolveTurnConfig(
  process.env.TURN_URL,
  process.env.TURN_USERNAME,
  process.env.TURN_CREDENTIAL
);

const configWarnings: string[] = [...stunResult.warnings, ...turnResult.warnings];

export const mongoUriValid = rawMongoUri.length > 0 && MONGO_URI_REGEX.test(rawMongoUri);
if (rawMongoUri && !mongoUriValid) {
  configWarnings.push(
    'MONGODB_URI is set but does not start with mongodb:// or mongodb+srv://. Ignoring invalid URI.'
  );
}

const hasAnyAdminEnv = Boolean(rawAdminEmail || rawAdminPassword);
export const envAdminValid =
  EMAIL_REGEX.test(rawAdminEmail) && rawAdminPassword.length >= 6;

if (hasAnyAdminEnv && !envAdminValid) {
  if (!rawAdminEmail || !EMAIL_REGEX.test(rawAdminEmail)) {
    configWarnings.push(
      'ADMIN_EMAIL must be a valid email address when configuring environment-based admin authentication.'
    );
  }
  if (!rawAdminPassword) {
    configWarnings.push(
      'ADMIN_EMAIL is set without ADMIN_PASSWORD. Set both together to enable env-based admin sign-in.'
    );
  } else if (rawAdminPassword.length < 6) {
    configWarnings.push(
      'ADMIN_PASSWORD is shorter than 6 characters and was ignored for safety.'
    );
  }
} else if (envAdminValid && rawAdminPassword.length < 8) {
  configWarnings.push('ADMIN_PASSWORD is set but using 8+ characters is strongly recommended.');
}

const hasExplicitSessionSecret = Boolean(
  (process.env.JWT_SECRET ?? '').trim() || (process.env.SESSION_SECRET ?? '').trim()
);
if (process.env.NODE_ENV === 'production' && !hasExplicitSessionSecret) {
  configWarnings.push(
    'JWT_SECRET/SESSION_SECRET is not set in production; admin tokens will invalidate on server restart.'
  );
}

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  PORT: Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 3000,
  APP_URL: (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  MONGODB_URI: mongoUriValid ? rawMongoUri : '',
  MONGODB_URI_CONFIGURED: rawMongoUri.length > 0,
  SESSION_SECRET:
    (process.env.JWT_SECRET ?? '').trim() ||
    (process.env.SESSION_SECRET ?? '').trim() ||
    crypto.randomBytes(32).toString('hex'),
  IP_HASH_SALT:
    (process.env.IP_HASH_SALT ?? '').trim() ||
    crypto.randomBytes(16).toString('hex'),
  ADMIN_EMAIL: rawAdminEmail,
  ADMIN_PASSWORD: rawAdminPassword,
  STUN_URLS: stunResult.urls,
  STUN_FROM_ENV: Boolean(process.env.STUN_URLS?.trim()),
  TURN_URLS: turnResult.urls,
  TURN_USERNAME: turnResult.username,
  TURN_CREDENTIAL: turnResult.credential,
  TURN_ENABLED: turnResult.enabled,
  isProduction: process.env.NODE_ENV === 'production',
  CONFIG_WARNINGS: configWarnings,
};

export function logConfigDiagnostics(): void {
  for (const warning of env.CONFIG_WARNINGS) {
    console.warn(`[StrangerConnect][Config] ${warning}`);
  }
}

export function getAllowedOrigins(): string[] {
  const origins = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    env.APP_URL,
  ]);
  return Array.from(origins).filter(Boolean);
}

export function buildRtcConfig() {
  const iceServers: Array<{
    urls: string | string[];
    username?: string;
    credential?: string;
  }> = [{ urls: env.STUN_URLS }];

  if (env.TURN_ENABLED) {
    iceServers.push({
      urls: env.TURN_URLS.length === 1 ? env.TURN_URLS[0] : env.TURN_URLS,
      username: env.TURN_USERNAME,
      credential: env.TURN_CREDENTIAL,
    });
  }

  return { iceServers, hasTurnServer: env.TURN_ENABLED };
}
