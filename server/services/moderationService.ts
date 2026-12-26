const BLOCKED_TERMS_PATTERN =
  /\b(kill\s+yourself|kys|csam|child\s+porn|doxx?\s+you|send\s+nudes?\s+or\s+else)\b/i;

const SUSPICIOUS_LINK_PATTERN =
  /(bit\.ly|tinyurl\.com|t\.me\/|discord\.gg\/|free\s*crypto|double\s*your\s*(btc|eth|crypto)|click\s+here\s+to\s+claim)/i;

const PROFANITY_LIST = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'cunt',
  'slut',
  'whore',
  'nigger',
  'faggot',
];

const PROFANITY_REGEX = new RegExp(`\\b(${PROFANITY_LIST.join('|')})\\b`, 'gi');

export function sanitizeText(input: string, maxLength = 800): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeInterests(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of input) {
    if (typeof item !== 'string') continue;
    const cleaned = sanitizeText(item, 24)
      .replace(/[^a-zA-Z0-9\s\-+#]/g, '')
      .trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
    if (result.length >= 8) break;
  }
  return result;
}

export interface ModerationCheckResult {
  allowed: boolean;
  moderated: boolean;
  sanitized: string;
  reason?: string;
  severity?: 'warning' | 'critical';
}

export function moderateMessage(rawText: string): ModerationCheckResult {
  const sanitized = sanitizeText(rawText, 800);
  if (!sanitized) {
    return { allowed: false, moderated: false, sanitized: '', reason: 'Message cannot be empty.' };
  }

  // Block repeated single-character spam floods
  if (/(.)\1{19,}/.test(sanitized)) {
    return {
      allowed: false,
      moderated: true,
      sanitized: '',
      reason: 'Message blocked due to repeated character spam.',
      severity: 'warning',
    };
  }

  // Block severe harassment / harmful content
  if (BLOCKED_TERMS_PATTERN.test(sanitized)) {
    return {
      allowed: false,
      moderated: true,
      sanitized: '',
      reason: 'Message blocked by StrangerConnect safety guidelines.',
      severity: 'critical',
    };
  }

  // Block common phishing/scam solicitation patterns
  if (SUSPICIOUS_LINK_PATTERN.test(sanitized)) {
    return {
      allowed: false,
      moderated: true,
      sanitized: '',
      reason: 'Suspicious external link or solicitation was blocked for safety.',
      severity: 'warning',
    };
  }

  // Mask mild/common profanity while allowing conversation to continue
  const masked = sanitized.replace(PROFANITY_REGEX, (match) =>
    match[0] + '*'.repeat(Math.max(1, match.length - 1))
  );

  return {
    allowed: true,
    moderated: masked !== sanitized,
    sanitized: masked,
  };
}

export class SlidingWindowLimiter {
  private buckets = new Map<string, number[]>();

  public check(key: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    const cutoff = now - windowMs;
    const timestamps = (this.buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    if (timestamps.length >= maxRequests) {
      this.buckets.set(key, timestamps);
      return false;
    }
    timestamps.push(now);
    this.buckets.set(key, timestamps);
    return true;
  }

  public prune(windowMs = 60_000): void {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of this.buckets.entries()) {
      const remaining = timestamps.filter((ts) => ts > cutoff);
      if (remaining.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, remaining);
      }
    }
  }
}
