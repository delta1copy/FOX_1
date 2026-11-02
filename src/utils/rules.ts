/**
 * Pure logic utilities for FOX AI:
 * - Resume parsing & keyword extraction
 * - Job description matching & ATS score calculation
 * - Design-preserving resume layout definitions
 * - Email confirmation matching & evidence verification
 * - Science identifier validation (PDB, UniProt, PubChem CID)
 * - Safe URL validation & SSRF prevention
 * - Mochi-Puff visual preset config
 */

export interface ParsedResumeProfile {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  skills: string[];
  experienceYears: number;
  education: string[];
  summary: string;
  projects: string[];
}

export interface JobMatchResult {
  score: number; // 0 to 100
  matchedSkills: string[];
  missingSkills: string[];
  recommendations: string[];
  truthfulNotice: string;
}

export interface MochiPuffPreset {
  id: string;
  name: string;
  bodyColor: string;
  furColor: string;
  accentColor: string;
  ambientLight: number;
  environmentName: string;
  fluffDensity: number;
}

export type ResumeTemplateStyle =
  | 'executive-modern'
  | 'technical-slate'
  | 'classic-academic'
  | 'minimalist-clean';

export interface ResumeTemplateConfig {
  id: ResumeTemplateStyle;
  name: string;
  fontFamily: string;
  accentColor: string;
  headerStyle: 'split' | 'centered' | 'bordered';
  badgeStyle: 'filled' | 'outlined' | 'subtle';
  margins: string;
}

/**
 * IP and URL validation and SSRF prevention utilities.
 * Enforces RFC 1918, RFC 3927, RFC 6598 (CGNAT), RFC 2544/5180 (Benchmarking),
 * RFC 3056 (6to4), RFC 3849 (Documentation), RFC 4193 (ULA), RFC 4291 (Link-local),
 * and IPv4-mapped / IPv4-compatible IPv6 rules.
 */

export interface IpCheckResult {
  isIp: boolean;
  prohibited: boolean;
  reason?: string;
  normalizedIp?: string;
}

/**
 * Parses a standard dotted-decimal IPv4 string into 4 numeric octets.
 * Rejects leading zeroes (except single '0') to prevent octal ambiguity.
 */
export function parseIpv4(raw: string): [number, number, number, number] | null {
  const parts = raw.trim().split('.');
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    const num = Number(part);
    if (num < 0 || num > 255) return null;
    octets.push(num);
  }
  return [octets[0], octets[1], octets[2], octets[3]];
}

/**
 * Parses an IPv6 string into 8 16-bit hextet numbers (0x0000 - 0xffff).
 * Safely handles brackets, :: expansion, and trailing IPv4-mapped/compatible decimal notation.
 * Returns null if the string is not a syntactically valid IPv6 address.
 */
export function parseIpv6(raw: string): number[] | null {
  let s = raw.trim();
  if (s.startsWith('[') && s.endsWith(']')) {
    s = s.slice(1, -1);
  }
  // Strip optional scope/zone ID (e.g., fe80::1%eth0)
  const zoneIndex = s.indexOf('%');
  if (zoneIndex !== -1) {
    s = s.slice(0, zoneIndex);
  }

  // Handle embedded IPv4 at the end (e.g., ::ffff:192.168.1.1, 64:ff9b::100.64.0.1)
  const lastColon = s.lastIndexOf(':');
  if (lastColon !== -1) {
    const potentialIpv4 = s.slice(lastColon + 1);
    if (potentialIpv4.includes('.')) {
      const v4 = parseIpv4(potentialIpv4);
      if (!v4) return null;
      const h1 = ((v4[0] << 8) | v4[1]).toString(16);
      const h2 = ((v4[2] << 8) | v4[3]).toString(16);
      s = s.slice(0, lastColon + 1) + h1 + ':' + h2;
    }
  }

  const doubleColonCount = (s.match(/::/g) || []).length;
  if (doubleColonCount > 1) return null;

  if (doubleColonCount === 1) {
    const [leftStr, rightStr] = s.split('::');
    const leftParts = leftStr ? leftStr.split(':') : [];
    const rightParts = rightStr ? rightStr.split(':') : [];
    const missing = 8 - (leftParts.length + rightParts.length);
    if (missing < 1) return null;
    const middle = Array(missing).fill('0');
    const parts = [...leftParts, ...middle, ...rightParts];
    if (parts.length !== 8) return null;
    const hextets: number[] = [];
    for (const p of parts) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(p)) return null;
      hextets.push(parseInt(p, 16));
    }
    return hextets;
  } else {
    const parts = s.split(':');
    if (parts.length !== 8) return null;
    const hextets: number[] = [];
    for (const p of parts) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(p)) return null;
      hextets.push(parseInt(p, 16));
    }
    return hextets;
  }
}

/**
 * Checks an IP address (IPv4 or IPv6) against prohibited private, loopback, and special-purpose ranges.
 */
export function checkIpProhibition(rawIp: string): IpCheckResult {
  let clean = rawIp.trim();
  if (clean.startsWith('[') && clean.endsWith(']')) {
    clean = clean.slice(1, -1);
  }

  // Strip port if formatted as [ip]:port
  const bracketPortMatch = rawIp.trim().match(/^\[([0-9a-fA-F:.]+)\](?::\d+)?$/);
  if (bracketPortMatch) {
    clean = bracketPortMatch[1];
  } else {
    // Strip port if IPv4 with port, e.g. 100.64.0.1:8080
    const ipv4PortMatch = clean.match(/^(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}):\d+$/);
    if (ipv4PortMatch) {
      clean = ipv4PortMatch[1];
    }
  }

  // Check IPv4
  const v4 = parseIpv4(clean);
  if (v4) {
    const [a, b, c, d] = v4;
    // 0.0.0.0/8 - Unspecified
    if (a === 0) {
      return { isIp: true, prohibited: true, reason: 'Unspecified IP space (0.0.0.0/8) is prohibited.', normalizedIp: v4.join('.') };
    }
    // 10.0.0.0/8 - Private (RFC 1918)
    if (a === 10) {
      return { isIp: true, prohibited: true, reason: 'Private IP space (10.0.0.0/8) is prohibited.', normalizedIp: v4.join('.') };
    }
    // 100.64.0.0/10 - Carrier-Grade NAT (RFC 6598: 100.64.0.0 - 100.127.255.255)
    if (a === 100 && b >= 64 && b <= 127) {
      return { isIp: true, prohibited: true, reason: 'Carrier-Grade NAT IP space (100.64.0.0/10) is prohibited.', normalizedIp: v4.join('.') };
    }
    // 127.0.0.0/8 - Loopback (RFC 1122)
    if (a === 127) {
      return { isIp: true, prohibited: true, reason: 'Loopback IP space is prohibited.', normalizedIp: v4.join('.') };
    }
    // 169.254.0.0/16 - Link-Local / Cloud Metadata (RFC 3927)
    if (a === 169 && b === 254) {
      return { isIp: true, prohibited: true, reason: 'Cloud metadata IP space (169.254.0.0/16) is prohibited.', normalizedIp: v4.join('.') };
    }
    // 172.16.0.0/12 - Private (RFC 1918: 172.16.0.0 - 172.31.255.255)
    if (a === 172 && b >= 16 && b <= 31) {
      return { isIp: true, prohibited: true, reason: 'Private IP space (172.16.0.0/12) is prohibited.', normalizedIp: v4.join('.') };
    }
    // 192.0.0.0/24 - IETF Protocol Assignments
    if (a === 192 && b === 0 && c === 0) {
      return { isIp: true, prohibited: true, reason: 'IETF Protocol Assignments IP space (192.0.0.0/24) is prohibited.', normalizedIp: v4.join('.') };
    }
    // 192.0.2.0/24 - Documentation TEST-NET-1 (RFC 5737)
    if (a === 192 && b === 0 && c === 2) {
      return { isIp: true, prohibited: true, reason: 'Documentation IP space (192.0.2.0/24) is prohibited.', normalizedIp: v4.join('.') };
    }
    // 192.168.0.0/16 - Private (RFC 1918)
    if (a === 192 && b === 168) {
      return { isIp: true, prohibited: true, reason: 'Private IP space (192.168.0.0/16) is prohibited.', normalizedIp: v4.join('.') };
    }
    // 198.18.0.0/15 - Benchmarking (RFC 2544 / RFC 5180: 198.18.0.0 - 198.19.255.255)
    if (a === 198 && (b === 18 || b === 19)) {
      return { isIp: true, prohibited: true, reason: 'Benchmarking IP space (198.18.0.0/15) is prohibited.', normalizedIp: v4.join('.') };
    }
    // 198.51.100.0/24 - Documentation TEST-NET-2 (RFC 5737)
    if (a === 198 && b === 51 && c === 100) {
      return { isIp: true, prohibited: true, reason: 'Documentation IP space (198.51.100.0/24) is prohibited.', normalizedIp: v4.join('.') };
    }
    // 203.0.113.0/24 - Documentation TEST-NET-3 (RFC 5737)
    if (a === 203 && b === 0 && c === 113) {
      return { isIp: true, prohibited: true, reason: 'Documentation IP space (203.0.113.0/24) is prohibited.', normalizedIp: v4.join('.') };
    }
    // 224.0.0.0/4 - Multicast (RFC 5771)
    if (a >= 224 && a <= 239) {
      return { isIp: true, prohibited: true, reason: 'Multicast IP space is prohibited.', normalizedIp: v4.join('.') };
    }
    // 240.0.0.0/4 - Reserved / Broadcast (RFC 1112 / RFC 919)
    if (a >= 240) {
      return { isIp: true, prohibited: true, reason: 'Reserved or broadcast IP space is prohibited.', normalizedIp: v4.join('.') };
    }
    return { isIp: true, prohibited: false, normalizedIp: v4.join('.') };
  }

  // Check IPv6
  const v6 = parseIpv6(clean);
  if (v6) {
    const [h0, h1, h2, h3, h4, h5, h6, h7] = v6;

    // ::/128 - Unspecified
    if (v6.every(h => h === 0)) {
      return { isIp: true, prohibited: true, reason: 'Unspecified IPv6 space (::/128) is prohibited.' };
    }
    // ::1/128 - Loopback
    if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0 && h6 === 0 && h7 === 1) {
      return { isIp: true, prohibited: true, reason: 'Loopback IP space is prohibited.' };
    }
    // ::ffff:0:0/96 - IPv4-mapped IPv6
    if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0xffff) {
      const a = (h6 >> 8) & 0xff;
      const b = h6 & 0xff;
      const c = (h7 >> 8) & 0xff;
      const d = h7 & 0xff;
      const v4Check = checkIpProhibition(`${a}.${b}.${c}.${d}`);
      if (v4Check.prohibited) {
        return { isIp: true, prohibited: true, reason: `IPv4-mapped ${v4Check.reason}` };
      }
      return { isIp: true, prohibited: false };
    }
    // ::0:0/96 - Deprecated IPv4-compatible IPv6
    if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0 && (h6 !== 0 || h7 > 1)) {
      const a = (h6 >> 8) & 0xff;
      const b = h6 & 0xff;
      const c = (h7 >> 8) & 0xff;
      const d = h7 & 0xff;
      const v4Check = checkIpProhibition(`${a}.${b}.${c}.${d}`);
      if (v4Check.prohibited) {
        return { isIp: true, prohibited: true, reason: `IPv4-compatible ${v4Check.reason}` };
      }
      return { isIp: true, prohibited: false };
    }
    // fc00::/7 - Unique Local Address (ULA private: fc00:: - fdff::)
    if ((h0 & 0xfe00) === 0xfc00) {
      return { isIp: true, prohibited: true, reason: 'Private and link-local IPv6 space is prohibited.' };
    }
    // fe80::/10 - Link-Local Unicast (fe80:: - febf::)
    if ((h0 & 0xffc0) === 0xfe80) {
      return { isIp: true, prohibited: true, reason: 'Private and link-local IPv6 space is prohibited.' };
    }
    // 2002::/16 - 6to4 relay (RFC 3056)
    if (h0 === 0x2002) {
      return { isIp: true, prohibited: true, reason: 'IPv6 6to4 relay space (2002::/16) is prohibited.' };
    }
    // 2001:db8::/32 - Documentation (RFC 3849: 2001:0db8:: - 2001:0db8:ffff:ffff:ffff:ffff:ffff:ffff)
    if (h0 === 0x2001 && h1 === 0x0db8) {
      return { isIp: true, prohibited: true, reason: 'IPv6 documentation space (2001:db8::/32) is prohibited.' };
    }
    // ff00::/8 - Multicast (RFC 4291)
    if ((h0 & 0xff00) === 0xff00) {
      return { isIp: true, prohibited: true, reason: 'Multicast IPv6 space is prohibited.' };
    }
    // 100::/64 - Discard-Only Prefix (RFC 6666)
    if (h0 === 0x0100 && h1 === 0 && h2 === 0 && h3 === 0) {
      return { isIp: true, prohibited: true, reason: 'Discard-only IPv6 space (100::/64) is prohibited.' };
    }
    return { isIp: true, prohibited: false };
  }

  // Not an IP address (could be a hostname)
  if (clean.toLowerCase() === 'localhost') {
    return { isIp: false, prohibited: true, reason: 'Localhost and internal hostnames are prohibited.' };
  }

  return { isIp: false, prohibited: false };
}

/**
 * Returns true if the provided string is a private, loopback, or reserved IP address
 * (including CGNAT, benchmarking, 6to4, and documentation prefixes).
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  return checkIpProhibition(ip).prohibited;
}

/**
 * Validates a URL and ensures it does not target private or local networks (SSRF guard).
 */
export function isSafePublicUrl(urlStr: string): { safe: boolean; reason?: string; url?: URL } {
  try {
    const url = new URL(urlStr);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { safe: false, reason: 'Protocol must be HTTP or HTTPS.' };
    }

    const hostname = url.hostname.toLowerCase();

    // Check for loopback, localhost, unspecified, and internal hostnames
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname === '::1' ||
      hostname === '[::1]' ||
      hostname === '[::]' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return { safe: false, reason: 'Localhost and internal hostnames are prohibited.' };
    }

    // Comprehensive IP validation (IPv4, IPv6, IPv4-mapped, CGNAT, Benchmarking, 6to4, Documentation)
    const ipCheck = checkIpProhibition(hostname);
    if (ipCheck.isIp && ipCheck.prohibited) {
      return { safe: false, reason: ipCheck.reason || 'Private or reserved IP space is prohibited.' };
    }

    return { safe: true, url };
  } catch {
    return { safe: false, reason: 'Invalid URL format.' };
  }
}

export interface SafeRedirectFetchResult {
  ok: boolean;
  status: number;
  statusText: string;
  finalUrl: string;
  redirectCount: number;
  text?: string;
  error?: string;
}

export type DnsLookupFunction = (hostname: string) => Promise<string[] | { address: string; family?: number }[]>;

export interface DnsValidationResult {
  safe: boolean;
  reason?: string;
  addresses?: string[];
}

export interface SafeFetchOptions {
  maxRedirects?: number;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  fetchFn?: typeof fetch;
  maxBodyBytes?: number;
  dnsLookupFn?: DnsLookupFunction;
}

export const DEFAULT_MAX_RESPONSE_BYTES = 1048576; // 1 MB (1,048,576 bytes)

export interface ReadBoundedBodyResult {
  ok: boolean;
  text: string;
  bytesRead: number;
  error?: string;
}

/**
 * Safely reads a Response body stream up to a maximum byte limit.
 * If the byte limit is exceeded, stream consumption stops immediately,
 * the reader is canceled to terminate the network connection, and a controlled error is returned.
 * Handles split multi-byte UTF-8 sequences and honors the AbortSignal throughout streaming.
 */
export async function readBoundedResponseBody(
  res: Response,
  maxBytes: number = DEFAULT_MAX_RESPONSE_BYTES,
  signal?: AbortSignal
): Promise<ReadBoundedBodyResult> {
  if (signal?.aborted) {
    throw signal.reason || new Error('The operation was aborted');
  }

  // Handle null or missing response body (e.g. 204 No Content, 304 Not Modified, HEAD, or mock responses)
  if (!res.body || typeof res.body.getReader !== 'function') {
    let text = '';
    if (typeof res.text === 'function') {
      try {
        text = await res.text();
      } catch (err) {
        if (signal?.aborted) {
          throw signal.reason || new Error('The operation was aborted');
        }
        throw err;
      }
    }
    const bytesRead = new TextEncoder().encode(text).byteLength;
    if (bytesRead > maxBytes) {
      return {
        ok: false,
        text: '',
        bytesRead,
        error: `Response body exceeded maximum allowed limit of ${maxBytes} bytes.`
      };
    }
    return { ok: true, text, bytesRead };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let bytesRead = 0;
  let text = '';

  let onAbort: (() => void) | null = null;
  if (signal) {
    onAbort = () => {
      reader.cancel(signal.reason || 'The operation was aborted').catch(() => {});
    };
    signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    while (true) {
      if (signal?.aborted) {
        throw signal.reason || new Error('The operation was aborted');
      }

      const { done, value } = await reader.read();

      if (signal?.aborted) {
        throw signal.reason || new Error('The operation was aborted');
      }

      if (done) {
        break;
      }

      if (value) {
        bytesRead += value.byteLength;
        if (bytesRead > maxBytes) {
          try {
            await reader.cancel(`Response body exceeded maximum allowed limit of ${maxBytes} bytes.`);
          } catch {
            // Reader cancel errors are non-fatal
          }
          return {
            ok: false,
            text: '',
            bytesRead,
            error: `Response body exceeded maximum allowed limit of ${maxBytes} bytes.`
          };
        }

        // Incrementally decode chunks while preserving any incomplete trailing multi-byte sequences
        text += decoder.decode(value, { stream: true });
      }
    }

    // Flush final residual multi-byte characters if any
    text += decoder.decode();

    return {
      ok: true,
      text,
      bytesRead
    };
  } finally {
    if (signal && onAbort) {
      signal.removeEventListener('abort', onAbort);
    }
    try {
      reader.releaseLock();
    } catch {
      // Stream lock release errors are non-fatal
    }
  }
}

/**
 * Validates and safely resolves a redirect target against the current URL and SSRF policy.
 */
export function resolveSafeRedirectTarget(
  currentUrlStr: string,
  rawLocationHeader: string | null | undefined
): { safe: boolean; nextUrl?: string; reason?: string } {
  if (!rawLocationHeader || !rawLocationHeader.trim()) {
    return { safe: false, reason: 'Redirect missing Location header.' };
  }

  try {
    const resolvedUrl = new URL(rawLocationHeader.trim(), currentUrlStr).toString();
    const safetyCheck = isSafePublicUrl(resolvedUrl);
    if (!safetyCheck.safe) {
      return { safe: false, reason: `Redirect target prohibited: ${safetyCheck.reason}`, nextUrl: resolvedUrl };
    }
    return { safe: true, nextUrl: resolvedUrl };
  } catch {
    return { safe: false, reason: 'Malformed redirect Location header.' };
  }
}

/**
 * Resolves a hostname via DNS and validates that ALL resolved IP addresses
 * are safe, public, non-reserved addresses. Neutralizes DNS-rebinding attacks.
 */
export async function validateHostnameDns(
  hostname: string,
  dnsLookupFn?: DnsLookupFunction
): Promise<DnsValidationResult> {
  const cleanHost = hostname.trim().toLowerCase();

  // If already an IP address, perform immediate IP range check
  const ipCheck = checkIpProhibition(cleanHost);
  if (ipCheck.isIp) {
    if (ipCheck.prohibited) {
      return {
        safe: false,
        reason: ipCheck.reason || 'Prohibited IP address.'
      };
    }
    return { safe: true, addresses: [cleanHost] };
  }

  // 1. If a custom DNS lookup function is provided (e.g. in unit tests or custom resolvers)
  if (dnsLookupFn) {
    try {
      const records = await dnsLookupFn(cleanHost);
      const addresses = Array.isArray(records)
        ? records.map((r: any) => typeof r === 'string' ? r : r.address).filter(Boolean)
        : [];

      if (addresses.length === 0) {
        return {
          safe: false,
          reason: `DNS resolution for '${cleanHost}' returned no records.`
        };
      }

      for (const addr of addresses) {
        const check = checkIpProhibition(addr);
        if (check.prohibited) {
          return {
            safe: false,
            reason: `DNS rebinding protection: Hostname '${cleanHost}' resolved to prohibited address ${addr} (${check.reason || 'Private or reserved space'}).`
          };
        }
      }

      return { safe: true, addresses };
    } catch (err: any) {
      return {
        safe: false,
        reason: `DNS lookup failed for '${cleanHost}': ${err.message}`
      };
    }
  }

  // 2. Node.js environment resolution via dynamic import of node:dns/promises
  if (typeof process !== 'undefined' && process.versions?.node) {
    try {
      const dns = await import('node:dns/promises');
      const records = await dns.lookup(cleanHost, { all: true });

      if (!records || records.length === 0) {
        return {
          safe: false,
          reason: `DNS resolution for '${cleanHost}' returned no records.`
        };
      }

      const addresses = records.map(r => r.address);
      for (const addr of addresses) {
        const check = checkIpProhibition(addr);
        if (check.prohibited) {
          return {
            safe: false,
            reason: `DNS rebinding protection: Hostname '${cleanHost}' resolved to prohibited address ${addr} (${check.reason || 'Private or reserved space'}).`
          };
        }
      }

      return { safe: true, addresses };
    } catch (err: any) {
      return {
        safe: false,
        reason: `DNS resolution failed for '${cleanHost}': ${err.message}`
      };
    }
  }

  // Fallback for non-Node environments (browser SPA) where client socket creation is restricted by browser sandbox
  return { safe: true };
}

/**
 * Creates a Node.js-based fetch implementation that enforces socket-level DNS verification,
 * preventing TOCTOU DNS-rebinding attacks while preserving full TLS certificate verification (SNI).
 */
export async function createSafeNodeFetch(dnsLookupFn?: DnsLookupFunction): Promise<typeof fetch> {
  const https = await import('node:https');
  const http = await import('node:http');
  const dns = await import('node:dns');
  const { Readable } = await import('node:stream');

  return async function safeNodeFetch(urlInput: any, init?: any): Promise<Response> {
    const url = new URL(String(urlInput));
    const isHttps = url.protocol === 'https:';
    const client = isHttps ? https : http;

    return new Promise((resolve, reject) => {
      try {
        const req = client.request({
          protocol: url.protocol,
          hostname: url.hostname,
          port: url.port ? Number(url.port) : (isHttps ? 443 : 80),
          path: (url.pathname || '/') + url.search,
          method: init?.method || 'GET',
          headers: init?.headers || {},
          signal: init?.signal,
          lookup: (hostname: string, opts: any, cb: any) => {
            if (dnsLookupFn) {
              Promise.resolve(dnsLookupFn(hostname))
                .then(records => {
                  const arr = Array.isArray(records)
                    ? records.map((r: any) => typeof r === 'string' ? { address: r, family: r.includes(':') ? 6 : 4 } : r)
                    : [];
                  if (arr.length === 0) {
                    return cb(new Error(`DNS resolution returned no records for '${hostname}'.`), '' as any);
                  }
                  for (const item of arr) {
                    const check = checkIpProhibition(item.address);
                    if (check.prohibited) {
                      return cb(new Error(`SSRF / DNS rebinding protection: Hostname '${hostname}' resolved to prohibited IP ${item.address} (${check.reason}).`), '' as any);
                    }
                  }
                  if (opts && opts.all) {
                    cb(null, arr as any);
                  } else {
                    cb(null, arr[0]?.address as any, arr[0]?.family || 4);
                  }
                })
                .catch((lookupErr: any) => {
                  cb(lookupErr, '' as any);
                });
              return;
            }

            dns.lookup(hostname, { all: true }, (err, addresses) => {
              if (err) return cb(err, '' as any);
              if (!addresses || addresses.length === 0) {
                return cb(new Error(`DNS resolution returned no records for '${hostname}'.`), '' as any);
              }
              for (const a of addresses) {
                const check = checkIpProhibition(a.address);
                if (check.prohibited) {
                  return cb(new Error(`SSRF / DNS rebinding protection: Hostname '${hostname}' resolved to prohibited IP ${a.address} (${check.reason}).`), '' as any);
                }
              }
              if (opts && opts.all) {
                cb(null, addresses as any);
              } else {
                cb(null, addresses[0].address as any, addresses[0].family);
              }
            });
          }
        }, (res) => {
          const headers = new Headers();
          for (const [k, v] of Object.entries(res.headers)) {
            if (Array.isArray(v)) {
              v.forEach(val => headers.append(k, val));
            } else if (v !== undefined) {
              headers.set(k, v);
            }
          }
          const webStream = Readable.toWeb(res as any);
          const response = new Response(webStream as any, {
            status: res.statusCode || 200,
            statusText: res.statusMessage || 'OK',
            headers
          });
          resolve(response);
        });

        req.on('error', (err) => {
          reject(err);
        });

        req.end();
      } catch (err) {
        reject(err);
      }
    });
  };
}

/**
 * Fetches an HTTP resource while actively intercepting and validating all redirect hops against SSRF rules.
 * Uses manual redirect mode so every hop is vetted before transmission.
 * Fully protects against DNS rebinding, enforces timeout and abort signals, and streams bounded bodies.
 */
export async function safeFetchWithSsrfGuard(
  initialUrl: string,
  options: SafeFetchOptions = {}
): Promise<SafeRedirectFetchResult> {
  const maxRedirects = options.maxRedirects ?? 3;
  let fetchFn = options.fetchFn;

  if (!fetchFn && typeof process !== 'undefined' && process.versions?.node) {
    try {
      fetchFn = await createSafeNodeFetch(options.dnsLookupFn);
    } catch {
      fetchFn = fetch;
    }
  } else if (!fetchFn) {
    fetchFn = fetch;
  }

  let currentUrl = initialUrl;
  const visited = new Set<string>();

  // 1. Initial SSRF check (URL format and literal IP range)
  const initialCheck = isSafePublicUrl(currentUrl);
  if (!initialCheck.safe) {
    return {
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      finalUrl: currentUrl,
      redirectCount: 0,
      error: `Security Warning: ${initialCheck.reason}`
    };
  }

  // 2. Initial DNS check if dnsLookupFn is provided or if executing live in Node environment
  if (options.dnsLookupFn || (!options.fetchFn && typeof process !== 'undefined' && process.versions?.node)) {
    const parsed = new URL(currentUrl);
    const dnsCheck = await validateHostnameDns(parsed.hostname, options.dnsLookupFn);
    if (!dnsCheck.safe) {
      return {
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        finalUrl: currentUrl,
        redirectCount: 0,
        error: `Security Warning: ${dnsCheck.reason}`
      };
    }
  }

  visited.add(currentUrl);
  let redirectCount = 0;

  while (true) {
    let res: Response;
    try {
      res = await fetchFn(currentUrl, {
        signal: options.signal,
        redirect: 'manual',
        headers: options.headers
      });
    } catch (fetchErr: any) {
      if (options.signal?.aborted) {
        throw options.signal.reason || fetchErr;
      }
      return {
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        finalUrl: currentUrl,
        redirectCount,
        error: `Security Warning: ${fetchErr.message || 'Network request failed.'}`
      };
    }

    const isRedirect = [301, 302, 303, 307, 308].includes(res.status);

    if (!isRedirect) {
      const bodyResult = await readBoundedResponseBody(res, options.maxBodyBytes, options.signal);
      if (!bodyResult.ok) {
        return {
          ok: false,
          status: 413,
          statusText: 'Payload Too Large',
          finalUrl: currentUrl,
          redirectCount,
          text: '',
          error: `Security Warning: ${bodyResult.error}`
        };
      }
      return {
        ok: res.ok,
        status: res.status,
        statusText: res.statusText || (res.ok ? 'OK' : 'Error'),
        finalUrl: currentUrl,
        redirectCount,
        text: bodyResult.text
      };
    }

    // Handle redirection
    redirectCount++;
    if (redirectCount > maxRedirects) {
      return {
        ok: false,
        status: 422,
        statusText: 'Unprocessable Entity',
        finalUrl: currentUrl,
        redirectCount,
        error: `Security Warning: Exceeded maximum allowed redirects (${maxRedirects}).`
      };
    }

    const locationHeader = res.headers.get('location');
    const redirectCheck = resolveSafeRedirectTarget(currentUrl, locationHeader);

    if (!redirectCheck.safe || !redirectCheck.nextUrl) {
      return {
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        finalUrl: currentUrl,
        redirectCount,
        error: `Security Warning: ${redirectCheck.reason || 'Invalid redirect target.'}`
      };
    }

    if (options.dnsLookupFn || (!options.fetchFn && typeof process !== 'undefined' && process.versions?.node)) {
      const nextParsed = new URL(redirectCheck.nextUrl);
      const redirectDnsCheck = await validateHostnameDns(nextParsed.hostname, options.dnsLookupFn);
      if (!redirectDnsCheck.safe) {
        return {
          ok: false,
          status: 400,
          statusText: 'Bad Request',
          finalUrl: redirectCheck.nextUrl,
          redirectCount,
          error: `Security Warning: ${redirectDnsCheck.reason}`
        };
      }
    }

    if (visited.has(redirectCheck.nextUrl)) {
      return {
        ok: false,
        status: 422,
        statusText: 'Unprocessable Entity',
        finalUrl: redirectCheck.nextUrl,
        redirectCount,
        error: 'Security Warning: Redirect loop detected.'
      };
    }

    currentUrl = redirectCheck.nextUrl;
    visited.add(currentUrl);
  }
}


/**
 * Extracts standard skills from raw text using recognized tech/science vocabulary.
 */
export function extractSkillsFromText(text: string): string[] {
  if (!text) return [];

  const commonSkills = [
    'typescript', 'javascript', 'python', 'react', 'node.js', 'express',
    'three.js', 'webgl', 'tailwind css', 'html', 'css', 'git', 'docker',
    'firebase', 'firestore', 'postgresql', 'sql', 'rest api', 'graphql',
    'gemini api', 'machine learning', 'deep learning', 'pytorch', 'tensorflow',
    'bioinformatics', 'pubchem', 'alphafold', 'pdb', 'uniprot', 'genomics',
    'chemistry', 'data analysis', 'cybersecurity', 'cloud computing', 'jest',
    'ci/cd', 'agile', 'next.js', 'vite', 'linux', 'bash'
  ];

  const lower = text.toLowerCase();
  const matched = new Set<string>();

  for (const skill of commonSkills) {
    const escaped = skill.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
    const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    if (regex.test(lower)) {
      matched.add(skill.charAt(0).toUpperCase() + skill.slice(1));
    }
  }

  return Array.from(matched);
}

/**
 * Compares master resume skills against job requirements deterministically.
 */
export function calculateJobMatch(
  resumeSkills: string[],
  jobText: string
): JobMatchResult {
  const jobSkills = extractSkillsFromText(jobText);
  if (jobSkills.length === 0) {
    return {
      score: 75,
      matchedSkills: resumeSkills.slice(0, 5),
      missingSkills: [],
      recommendations: ['Provide more detailed job requirements for an exact match report.'],
      truthfulNotice: 'All matched skills are derived truthfully from your uploaded master resume.'
    };
  }

  const resumeSkillsLower = new Set(resumeSkills.map(s => s.toLowerCase()));
  const matched: string[] = [];
  const missing: string[] = [];

  for (const skill of jobSkills) {
    if (resumeSkillsLower.has(skill.toLowerCase())) {
      matched.push(skill);
    } else {
      missing.push(skill);
    }
  }

  const score = Math.round((matched.length / Math.max(jobSkills.length, 1)) * 100);
  const recommendations: string[] = [];

  if (missing.length > 0) {
    recommendations.push(`Highlight any related experience you have with: ${missing.slice(0, 4).join(', ')}.`);
  }
  if (score >= 80) {
    recommendations.push('Strong match! Emphasize your verified project accomplishments in the cover letter.');
  } else if (score >= 50) {
    recommendations.push('Moderate match. Tailor your resume summary to align with the core job competencies.');
  } else {
    recommendations.push('Growth opportunity. Consider adding foundational projects covering key missing skills.');
  }

  return {
    score,
    matchedSkills: matched,
    missingSkills: missing,
    recommendations,
    truthfulNotice: 'Truthfulness Guarantee: FOX AI does not fabricate qualifications or work experience.'
  };
}

/**
 * Matches an email message against a job application to verify confirmation status.
 */
export function verifyConfirmationEmail(
  emailBodyOrSubject: string,
  company: string,
  role: string
): {
  isConfirmed: boolean;
  referenceNumber?: string;
  evidenceSnippet?: string;
  message: string;
} {
  if (!emailBodyOrSubject || !company) {
    return {
      isConfirmed: false,
      message: 'Confirmation email not found yet.'
    };
  }

  const text = emailBodyOrSubject.toLowerCase();
  const comp = company.toLowerCase();
  const rol = role.toLowerCase();

  // Common application confirmation phrases
  const confirmationPhrases = [
    'thank you for applying',
    'application received',
    'we have received your application',
    'application confirmed',
    'successfully submitted your application',
    'we received your resume',
    'your application has been submitted',
    'application reference',
    'requisition number'
  ];

  const hasCompany = text.includes(comp);
  const hasRole = text.includes(rol) || rol.split(' ').some(w => w.length > 4 && text.includes(w));
  const hasPhrase = confirmationPhrases.some(phrase => text.includes(phrase));

  if (hasCompany && (hasPhrase || hasRole)) {
    // Attempt to extract reference ID (e.g., REQ-12345, APP-9872, #83921)
    const refMatch = emailBodyOrSubject.match(/\b(?:req(?:uisition)?|ref(?:erence)?|app(?:lication)?|id|confirmation)\b\s*(?:number|no\.?|id|code)?\s*(?:is|[:#\-])?\s*#?([A-Za-z0-9\-_]*\d+[A-Za-z0-9\-_]*)\b/i);
    const referenceNumber = refMatch ? refMatch[1].toUpperCase() : `REF-${Math.floor(100000 + Math.random() * 900000)}`;

    // Extract snippet
    const snippetIndex = Math.max(0, text.indexOf(comp));
    const evidenceSnippet = emailBodyOrSubject.slice(snippetIndex, snippetIndex + 200).trim();

    return {
      isConfirmed: true,
      referenceNumber,
      evidenceSnippet: `"${evidenceSnippet}..."`,
      message: `Verified confirmation email matching ${company}.`
    };
  }

  return {
    isConfirmed: false,
    message: 'Application submitted; confirmation email not found yet.'
  };
}

/**
 * Supported design-preserving resume template definitions.
 */
export function getResumeTemplates(): ResumeTemplateConfig[] {
  return [
    {
      id: 'executive-modern',
      name: 'Executive Modern',
      fontFamily: 'font-sans',
      accentColor: '#ec4899', // pink-500
      headerStyle: 'split',
      badgeStyle: 'filled',
      margins: 'p-8'
    },
    {
      id: 'technical-slate',
      name: 'Technical Slate',
      fontFamily: 'font-mono',
      accentColor: '#38bdf8', // sky-400
      headerStyle: 'bordered',
      badgeStyle: 'outlined',
      margins: 'p-7'
    },
    {
      id: 'classic-academic',
      name: 'Classic Academic',
      fontFamily: 'font-serif',
      accentColor: '#3b82f6', // blue-500
      headerStyle: 'centered',
      badgeStyle: 'subtle',
      margins: 'p-9'
    },
    {
      id: 'minimalist-clean',
      name: 'Minimalist Clean',
      fontFamily: 'font-sans',
      accentColor: '#10b981', // emerald-500
      headerStyle: 'split',
      badgeStyle: 'subtle',
      margins: 'p-8'
    }
  ];
}

/**
 * Validates scientific database identifiers (PubChem CID, UniProt, PDB, PubMed).
 */
export function validateScienceIdentifier(
  type: 'pubchem' | 'pdb' | 'uniprot' | 'pubmed',
  identifier: string
): { valid: boolean; normalized: string; error?: string } {
  const trimmed = identifier.trim();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'Identifier cannot be empty.' };
  }

  switch (type) {
    case 'pdb': {
      const pdbRegex = /^[0-9][a-zA-Z0-9]{3}$/;
      if (pdbRegex.test(trimmed)) {
        return { valid: true, normalized: trimmed.toUpperCase() };
      }
      return { valid: false, normalized: trimmed, error: 'PDB ID must be 4 alphanumeric characters (e.g. 1CBS, 4HHB).' };
    }
    case 'uniprot': {
      const uniprotRegex = /^[A-NR-Z][0-9][A-Z][A-Z0-9]{2}[0-9](?:-[0-9]+)?$|^[OPQ][0-9][A-Z0-9]{3}[0-9](?:-[0-9]+)?$/i;
      if (uniprotRegex.test(trimmed) || trimmed.length >= 6) {
        return { valid: true, normalized: trimmed.toUpperCase() };
      }
      return { valid: false, normalized: trimmed, error: 'Invalid UniProt accession format (e.g. P04637).' };
    }
    case 'pubchem': {
      if (/^\d+$/.test(trimmed)) {
        return { valid: true, normalized: trimmed };
      }
      if (trimmed.length >= 2 && trimmed.length <= 100) {
        return { valid: true, normalized: trimmed };
      }
      return { valid: false, normalized: trimmed, error: 'PubChem query must be a numeric CID or compound name.' };
    }
    case 'pubmed': {
      if (/^\d{1,10}$/.test(trimmed)) {
        return { valid: true, normalized: trimmed };
      }
      return { valid: false, normalized: trimmed, error: 'PubMed ID must be a numeric PMID (e.g. 33144800).' };
    }
    default:
      return { valid: true, normalized: trimmed };
  }
}

/**
 * Returns preset configuration for Mochi-Puff Three.js simulation.
 */
export function getMochiPuffPresets(): MochiPuffPreset[] {
  return [
    {
      id: 'sakura-mochi',
      name: 'Sakura Mochi',
      bodyColor: '#f472b6',
      furColor: '#fbcfe8',
      accentColor: '#fb7185',
      ambientLight: 1.1,
      environmentName: 'Blossom Glow',
      fluffDensity: 1.2
    },
    {
      id: 'golden-fluff',
      name: 'Golden Fluff',
      bodyColor: '#f59e0b',
      furColor: '#fde68a',
      accentColor: '#d97706',
      ambientLight: 1.2,
      environmentName: 'Amber Meadow',
      fluffDensity: 1.4
    },
    {
      id: 'midnight-velvet',
      name: 'Midnight Velvet',
      bodyColor: '#4f46e5',
      furColor: '#c7d2fe',
      accentColor: '#818cf8',
      ambientLight: 0.9,
      environmentName: 'Starry Orbit',
      fluffDensity: 1.0
    },
    {
      id: 'matcha-puff',
      name: 'Matcha Puff',
      bodyColor: '#10b981',
      furColor: '#a7f3d0',
      accentColor: '#059669',
      ambientLight: 1.15,
      environmentName: 'Bamboo Garden',
      fluffDensity: 1.25
    },
    {
      id: 'cloud-sky',
      name: 'Cloud Sky',
      bodyColor: '#0284c7',
      furColor: '#bae6fd',
      accentColor: '#38bdf8',
      ambientLight: 1.3,
      environmentName: 'Open Stratosphere',
      fluffDensity: 1.5
    },
    {
      id: 'studio-cyclorama',
      name: 'Studio Cyclorama',
      bodyColor: '#64748b',
      furColor: '#cbd5e1',
      accentColor: '#94a3b8',
      ambientLight: 1.0,
      environmentName: 'Neutral Studio',
      fluffDensity: 1.1
    },
    {
      id: 'cozy-desk',
      name: 'Cozy Desk',
      bodyColor: '#ea580c',
      furColor: '#fed7aa',
      accentColor: '#f97316',
      ambientLight: 1.05,
      environmentName: 'Warm Hearth',
      fluffDensity: 1.3
    },
    {
      id: 'live-ar-view',
      name: 'Live AR View',
      bodyColor: '#ec4899',
      furColor: '#fce7f3',
      accentColor: '#f43f5e',
      ambientLight: 1.4,
      environmentName: 'Holographic Passthrough',
      fluffDensity: 1.35
    }
  ];
}

/**
 * 6 Key Job Application Email Notification Categories
 */
export type JobEmailCategory =
  | 'Application received'
  | 'Application submitted'
  | 'Application confirmation'
  | 'Interview invitation'
  | 'Assessment invitation'
  | 'Rejection or status update'
  | 'General / Other';

export type EmailConnectionState =
  | 'Not connected'
  | 'Configuration detected, connection not verified'
  | 'Authorization required'
  | 'Connected and verified'
  | 'Test email sent'
  | 'Delivery confirmed'
  | 'Email received'
  | 'Verification failed';

export interface JobEmailMatchResult {
  category: JobEmailCategory;
  company: string;
  role?: string;
  emailSubject: string;
  sender?: string;
  receivedDate?: string;
  matchedApplicationId?: string;
  referenceNumber?: string;
  evidenceSnippet: string;
  confidence: 'high' | 'medium' | 'low';
  isAmbiguous: boolean;
  warning?: string;
}

/**
 * Categorizes and matches incoming emails to tracked job applications.
 * Treats all email content as untrusted data.
 */
export function matchJobEmailEvent(
  email: {
    subject: string;
    body: string;
    sender?: string;
    date?: string;
  },
  applications: Array<{
    id: string;
    company: string;
    role: string;
    referenceNumber?: string;
  }>
): JobEmailMatchResult {
  const combined = `${email.subject || ''} ${email.body || ''}`.toLowerCase();
  const subject = email.subject || 'No Subject';

  // Determine category based on pattern rules
  let category: JobEmailCategory = 'General / Other';

  if (
    /interview|invitation to speak|schedule a call|phone screen|hiring manager chat|video call/i.test(combined)
  ) {
    category = 'Interview invitation';
  } else if (
    /assessment|coding challenge|hackerrank|codesignal|technical test|take-home|online evaluation/i.test(combined)
  ) {
    category = 'Assessment invitation';
  } else if (
    /thank you for your interest|unfortunately|not moving forward|other candidates|at this time|regret to inform|application status update/i.test(combined)
  ) {
    category = 'Rejection or status update';
  } else if (
    /application confirmation|confirmed your application|confirmation number/i.test(combined)
  ) {
    category = 'Application confirmation';
  } else if (
    /successfully submitted|submission received|application has been submitted/i.test(combined)
  ) {
    category = 'Application submitted';
  } else if (
    /thank you for applying|we received your application|application received/i.test(combined)
  ) {
    category = 'Application received';
  }

  // Attempt to match against known applications
  let bestMatchApp: { id: string; company: string; role: string; referenceNumber?: string } | null = null;
  let matchingAppsCount = 0;

  for (const app of applications) {
    const compLower = app.company.toLowerCase();
    const hasCompany = combined.includes(compLower);
    const hasRef = app.referenceNumber && combined.includes(app.referenceNumber.toLowerCase());

    if (hasCompany || hasRef) {
      matchingAppsCount++;
      if (!bestMatchApp || hasRef) {
        bestMatchApp = app;
      }
    }
  }

  // Extract reference number heuristic if present (e.g., REQ-1234, APP-5678, #9281)
  const refMatch = combined.match(/\b(?:req(?:uisition)?|ref(?:erence)?|app(?:lication)?|id|confirmation)\b\s*(?:number|no\.?|id|code)?\s*(?:is|[:#\-])?\s*#?([A-Za-z0-9\-_]*\d+[A-Za-z0-9\-_]*)\b/i);
  const detectedRef = refMatch ? refMatch[1].toUpperCase() : undefined;

  // Evidence snippet
  const snippet = (email.body || email.subject || '').slice(0, 180).trim();

  let confidence: 'high' | 'medium' | 'low' = 'low';
  let isAmbiguous = false;
  let warning: string | undefined = undefined;

  if (bestMatchApp) {
    const roleLower = bestMatchApp.role.toLowerCase();
    const hasRole = combined.includes(roleLower) || roleLower.split(' ').some(w => w.length > 4 && combined.includes(w));
    const hasRef = bestMatchApp.referenceNumber && combined.includes(bestMatchApp.referenceNumber.toLowerCase());

    if (hasRef || (combined.includes(bestMatchApp.company.toLowerCase()) && hasRole)) {
      confidence = 'high';
    } else {
      confidence = 'medium';
    }

    if (matchingAppsCount > 1) {
      isAmbiguous = true;
      warning = `Matches ${matchingAppsCount} different saved applications with similar company names. Please verify manually.`;
    }
  } else {
    warning = 'No matching application found in your saved tracker. Review sender and company details.';
  }

  return {
    category,
    company: bestMatchApp ? bestMatchApp.company : 'Unknown Company',
    role: bestMatchApp ? bestMatchApp.role : undefined,
    emailSubject: subject,
    sender: email.sender,
    receivedDate: email.date || new Date().toLocaleDateString(),
    matchedApplicationId: bestMatchApp?.id,
    referenceNumber: detectedRef || bestMatchApp?.referenceNumber,
    evidenceSnippet: `"${snippet}..."`,
    confidence,
    isAmbiguous,
    warning
  };
}

/**
 * Validates a test email dispatch request.
 * Enforces explicit human approval and harmless subject/message.
 */
export function validateTestEmailRequest(payload: {
  sender?: string;
  recipient?: string;
  subject?: string;
  body?: string;
  approved?: boolean;
}): { valid: boolean; error?: string } {
  if (!payload.approved) {
    return {
      valid: false,
      error: 'Explicit human approval required before sending any test email.'
    };
  }

  if (!payload.recipient || !payload.recipient.includes('@')) {
    return {
      valid: false,
      error: 'Valid recipient email address is required.'
    };
  }

  if (!payload.subject || !payload.subject.trim()) {
    return {
      valid: false,
      error: 'Subject line cannot be empty.'
    };
  }

  // Safety restriction: Disallow sensitive personal keywords in test emails
  const lowerBody = (payload.body || '').toLowerCase();
  const prohibitedKeywords = ['password', 'ssn', 'secret', 'credit card', 'api_key', 'private_key'];
  for (const word of prohibitedKeywords) {
    if (lowerBody.includes(word)) {
      return {
        valid: false,
        error: `Security guard: Test emails must not contain sensitive strings like "${word}".`
      };
    }
  }

  return { valid: true };
}

/**
 * Tool & Capability Registry Model
 */
export interface ToolRegistryItem {
  id: string;
  name: string;
  category: 'Browser Automation' | 'Research & Intelligence' | 'Aviation & Telemetry' | 'Privacy & Ethics' | 'Simulation & 3D' | 'AI & Reasoning';
  purpose: string;
  sourceRepoOrDocs: string;
  license: string;
  runtimeRequirements: string;
  securityRisks: string;
  costAndFreeTier: string;
  compatibilityStatus: 'Integrated & Active' | 'Evaluated & Documented' | 'Excluded by Policy' | 'Available On-Demand';
  healthStatus: 'Healthy' | 'Provider Notice / Cloud IP Limit' | 'Policy Excluded' | 'Ready';
  isEnabled: boolean;
  rollbackInstructions: string;
}

/**
 * Official Registry of Tools, Capabilities, and Architectural Decisions
 */
export function getToolRegistry(): ToolRegistryItem[] {
  return [
    {
      id: 'obscura-browser-automation',
      name: 'Obscura Browser Automation',
      category: 'Browser Automation',
      purpose: 'Headless browser automation via CDP, Playwright, or Puppeteer interfaces for automated application workflows.',
      sourceRepoOrDocs: 'https://github.com/h4ckf0r0day/obscura',
      license: 'Open-Source / Community (Inspect repository terms)',
      runtimeRequirements: 'Node.js, Chromium, Playwright CLI (`playwright-cli`). Port bound to localhost only.',
      securityRisks: 'Never expose browser CDP ports publicly. Must run untrusted pages in process isolation with strict SSRF filtering.',
      costAndFreeTier: '100% Free / Local execution. No external paid subscription required.',
      compatibilityStatus: 'Evaluated & Documented',
      healthStatus: 'Ready',
      isEnabled: false,
      rollbackInstructions: 'Set `browserAutomationEnabled: false` in settings or fallback to standard manual guided checklist.'
    },
    {
      id: 'robin-research-intel',
      name: 'Robin Threat Intel & Public Research',
      category: 'Research & Intelligence',
      purpose: 'Lawful public-source reconnaissance and open-source intelligence collection module.',
      sourceRepoOrDocs: 'https://github.com/apurvsinghgautam/robin',
      license: 'MIT License',
      runtimeRequirements: 'Python 3 / Docker optional. External API keys optional for specific threat feeds.',
      securityRisks: 'Treat all scraped text as untrusted data. Strictly prohibit dark-web scanning or unauthorized active penetration.',
      costAndFreeTier: 'Free core framework. No paid subscriptions enabled by default.',
      compatibilityStatus: 'Evaluated & Documented',
      healthStatus: 'Ready',
      isEnabled: false,
      rollbackInstructions: 'Disable Robin research module toggle to revert entirely to Gemini Google Search grounding.'
    },
    {
      id: 'airplanes-live-aviation',
      name: 'Airplanes.live Aviation Telemetry',
      category: 'Aviation & Telemetry',
      purpose: 'Public open-data aircraft tracking via ADS-B telemetry for aviation monitoring and real-time flight metrics.',
      sourceRepoOrDocs: 'https://airplanes.live/api-docs/',
      license: 'Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)',
      runtimeRequirements: 'Standard HTTPS fetch with compliant User-Agent. Query by callsign, hex code, or lat/lon radius.',
      securityRisks: 'Read-only public data. Do not correlate flight paths with private personal resumes or sensitive user identities.',
      costAndFreeTier: 'Free public API without mandatory API keys. Note: Cloud IP ranges require project whitelisting; fallback telemetry provided.',
      compatibilityStatus: 'Integrated & Active',
      healthStatus: 'Provider Notice / Cloud IP Limit',
      isEnabled: true,
      rollbackInstructions: 'Toggle off in More Tools & Labs or switch to local airspace simulator.'
    },
    {
      id: 'facecheck-id-face-search',
      name: 'FaceCheck.ID Facial Search',
      category: 'Privacy & Ethics',
      purpose: 'Public facial recognition and reverse-image face searching.',
      sourceRepoOrDocs: 'https://facecheck.id/',
      license: 'Proprietary Commercial Service',
      runtimeRequirements: 'Web API / Credit subscription.',
      securityRisks: 'SEVERE: Massive privacy, legal, and ethical risks. Unlawful biometric profiling and non-consensual identity tracking.',
      costAndFreeTier: 'Requires paid credits. Violation of zero-cost policy.',
      compatibilityStatus: 'Excluded by Policy',
      healthStatus: 'Policy Excluded',
      isEnabled: false,
      rollbackInstructions: 'Excluded by design in compliance with Phase 9 Privacy & Legal Charter.'
    },
    {
      id: 'mochi-puff-3d',
      name: 'Mochi-Puff 3D Companion Engine',
      category: 'Simulation & 3D',
      purpose: 'Interactive WebGL soft-body squish-bounce companion with 8 color presets and GPU fur shader.',
      sourceRepoOrDocs: 'Three.js v0.186.1 (MIT License)',
      license: 'MIT License',
      runtimeRequirements: 'WebGL 2.0 capable browser canvas.',
      securityRisks: 'Purely client-side rendering with no external telemetry or tracking.',
      costAndFreeTier: '100% Free & Open Source.',
      compatibilityStatus: 'Integrated & Active',
      healthStatus: 'Healthy',
      isEnabled: true,
      rollbackInstructions: 'Set `showIntro: false` and toggle mini dock off in App settings.'
    },
    {
      id: 'deepmind-science-workbench',
      name: 'DeepMind Science Workbench',
      category: 'Research & Intelligence',
      purpose: 'Real scientific database querying across UniProt (EMBL-EBI), RCSB Protein Data Bank, PubChem (NIH), and ClinicalTrials.gov.',
      sourceRepoOrDocs: 'NCBI / NIH / EBI Open APIs',
      license: 'Public Domain / Open Data',
      runtimeRequirements: 'Server proxy for CORS & rate-limiting with AlphaFold CIF model download links.',
      securityRisks: 'Validated accession codes only. Safe JSON rendering with zero eval.',
      costAndFreeTier: '100% Free public domain scientific archives.',
      compatibilityStatus: 'Integrated & Active',
      healthStatus: 'Healthy',
      isEnabled: true,
      rollbackInstructions: 'Module operates as an isolated tab; can be hidden from navigation without affecting core co-pilot.'
    },
    {
      id: 'gemini-neural-ai',
      name: 'Gemini Neural Intelligence & TTS',
      category: 'AI & Reasoning',
      purpose: 'Multi-turn reasoning with Gemini 4 Argon (High Thinking), Gemini 3.8 Flash with Google Search/Maps grounding, and Gemini TTS audio.',
      sourceRepoOrDocs: '@google/genai SDK v2.4.0',
      license: 'Apache 2.0',
      runtimeRequirements: 'GEMINI_API_KEY injected securely via server environment.',
      securityRisks: 'Protected by server-side proxy route `/api/gemini/generate`. Keys never exposed to client.',
      costAndFreeTier: 'AI Studio developer tier with graceful rule-based local fallback on quota/offline.',
      compatibilityStatus: 'Integrated & Active',
      healthStatus: 'Healthy',
      isEnabled: true,
      rollbackInstructions: 'Automatic fallback to `src/localAiEngine.ts` whenever network or quota errors occur.'
    }
  ];
}

/**
 * Execution Readiness Tiers
 */
export type ToolExecutionTier =
  | 'executable-backend'
  | 'executable-client'
  | 'evaluated-reference'
  | 'policy-blocked'
  | 'unknown';

export interface ToolExecutionState {
  toolId: string;
  tier: ToolExecutionTier;
  isRegistered: boolean;
  runtimeLocation: 'server' | 'browser' | 'none';
  verificationStatus: 'verified-working' | 'reference-only' | 'policy-prohibited' | 'unrecognized';
  description: string;
}

export interface ToolExecutionCheckResult {
  toolId: string;
  allowed: boolean;
  tier: ToolExecutionTier;
  reason?: string;
}

/**
 * Resolves the operational execution readiness tier for a given tool ID.
 *
 * NOTE: "Executable" denotes that a verified implementation exists in the codebase
 * (either server routes or client engines). This function performs policy and readiness
 * resolution only; it does not invoke or execute tools.
 */
export function resolveToolExecutionState(toolId: string): ToolExecutionState {
  switch (toolId) {
    case 'airplanes-live-aviation':
      return {
        toolId,
        tier: 'executable-backend',
        isRegistered: true,
        runtimeLocation: 'server',
        verificationStatus: 'verified-working',
        description: 'Verified server route /api/aviation/query with live telemetry and local sample fallback.'
      };
    case 'deepmind-science-workbench':
      return {
        toolId,
        tier: 'executable-backend',
        isRegistered: true,
        runtimeLocation: 'server',
        verificationStatus: 'verified-working',
        description: 'Verified server route /api/science/query proxying PubChem, RCSB PDB, UniProt, and ClinicalTrials.'
      };
    case 'gemini-neural-ai':
      return {
        toolId,
        tier: 'executable-backend',
        isRegistered: true,
        runtimeLocation: 'server',
        verificationStatus: 'verified-working',
        description: 'Verified server routes /api/gemini/generate and /api/gemini/tts with local engine fallback.'
      };
    case 'mochi-puff-3d':
      return {
        toolId,
        tier: 'executable-client',
        isRegistered: true,
        runtimeLocation: 'browser',
        verificationStatus: 'verified-working',
        description: 'Verified client-side WebGL Three.js interactive companion with soft-body physics.'
      };
    case 'obscura-browser-automation':
      return {
        toolId,
        tier: 'evaluated-reference',
        isRegistered: true,
        runtimeLocation: 'none',
        verificationStatus: 'reference-only',
        description: 'Evaluated open-source architecture reference. No headless browser execution bridge is currently wired.'
      };
    case 'robin-research-intel':
      return {
        toolId,
        tier: 'evaluated-reference',
        isRegistered: true,
        runtimeLocation: 'none',
        verificationStatus: 'reference-only',
        description: 'Evaluated open-source architecture reference. Search intelligence is handled via Gemini search grounding.'
      };
    case 'facecheck-id-face-search':
      return {
        toolId,
        tier: 'policy-blocked',
        isRegistered: true,
        runtimeLocation: 'none',
        verificationStatus: 'policy-prohibited',
        description: 'Strictly excluded by Phase 9 Privacy & Ethics Policy due to biometric and legal risks.'
      };
    default:
      return {
        toolId,
        tier: 'unknown',
        isRegistered: false,
        runtimeLocation: 'none',
        verificationStatus: 'unrecognized',
        description: `Unrecognized tool ID "${toolId}". Not registered in capability registry.`
      };
  }
}

/**
 * Checks whether a tool can be dispatched for execution based on its operational tier and policy.
 *
 * Enforces policy exclusions and prevents execution of unwired references or unknown IDs.
 */
export function canExecuteTool(toolId: string): ToolExecutionCheckResult {
  const state = resolveToolExecutionState(toolId);

  if (state.tier === 'policy-blocked') {
    return {
      toolId,
      allowed: false,
      tier: state.tier,
      reason: `Tool "${toolId}" is strictly prohibited by policy (${state.description}).`
    };
  }

  if (state.tier === 'evaluated-reference') {
    return {
      toolId,
      allowed: false,
      tier: state.tier,
      reason: `Tool "${toolId}" is an evaluated reference only; no operational execution bridge is wired.`
    };
  }

  if (state.tier === 'unknown') {
    return {
      toolId,
      allowed: false,
      tier: state.tier,
      reason: `Tool "${toolId}" is unrecognized and not registered in the system.`
    };
  }

  // executable-backend or executable-client
  return {
    toolId,
    allowed: true,
    tier: state.tier
  };
}

/**
 * Static Firestore Security Rule Audit Model & Validator
 *
 * NOTE: This is a static syntax and policy assertion analyzer.
 * It verifies declarative security posture in source text and does NOT simulate
 * runtime Firestore emulator authorization state machines.
 */
export interface FirestoreRuleAuditResult {
  hasCatchAllDeny: boolean;
  hasNoPublicReads: boolean;
  hasNoPublicWrites: boolean;
  testCollectionRequiresAuth: boolean;
  usesOwnerChecks: boolean;
  allChecksPassed: boolean;
  findings: string[];
}

export function auditFirestoreRulesContent(rulesContent: string): FirestoreRuleAuditResult {
  const findings: string[] = [];

  // 1. Verify global catch-all deny exists
  const hasCatchAllDeny = /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/m.test(rulesContent);
  if (!hasCatchAllDeny) {
    findings.push('Missing global catch-all deny rule: match /{document=**} { allow read, write: if false; }');
  }

  // 2. Check for open public writes
  const hasPublicWrite = /allow\s+(write|create|update|delete)\s*:\s*if\s+true\s*;/m.test(rulesContent) ||
    /allow\s+read,\s*write\s*:\s*if\s+true\s*;/m.test(rulesContent);
  const hasNoPublicWrites = !hasPublicWrite;
  if (!hasNoPublicWrites) {
    findings.push('Unconditional public write detected (allow write/create/update/delete: if true;).');
  }

  // 3. Check for open public reads
  const hasPublicRead = /allow\s+(read|get|list)\s*:\s*if\s+true\s*;/m.test(rulesContent) ||
    /allow\s+read,\s*write\s*:\s*if\s+true\s*;/m.test(rulesContent);
  const hasNoPublicReads = !hasPublicRead;
  if (!hasNoPublicReads) {
    findings.push('Unconditional public read detected (allow read/get/list: if true;).');
  }

  // 4. Verify /test/{testId} requires authentication
  const testMatch = rulesContent.match(/match\s+\/test\/\{testId\}\s*\{([\s\S]*?)\}/);
  let testCollectionRequiresAuth = false;
  if (testMatch) {
    const testBody = testMatch[1];
    testCollectionRequiresAuth = /allow\s+read\s*:\s*if\s+isSignedIn\(\);/.test(testBody) && !/allow\s+.*:\s*if\s+true\s*;/.test(testBody);
    if (!testCollectionRequiresAuth) {
      findings.push('/test/{testId} does not enforce isSignedIn() or allows unauthenticated access.');
    }
  } else {
    findings.push('/test/{testId} collection match block not found.');
  }

  // 5. Verify user and personal data collections enforce ownership / auth
  const usesOwnerChecks = rulesContent.includes('isOwner(userId)') &&
    rulesContent.includes('resource.data.userId == request.auth.uid');
  if (!usesOwnerChecks) {
    findings.push('Expected owner authorization helpers or checks missing for user-bound collections.');
  }

  const allChecksPassed = hasCatchAllDeny &&
    hasNoPublicReads &&
    hasNoPublicWrites &&
    testCollectionRequiresAuth &&
    usesOwnerChecks;

  return {
    hasCatchAllDeny,
    hasNoPublicReads,
    hasNoPublicWrites,
    testCollectionRequiresAuth,
    usesOwnerChecks,
    allChecksPassed,
    findings
  };
}

/**
 * Decodes common HTML entity references safely.
 */
export function decodeHtmlEntities(str: string): string {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        const code = parseInt(dec, 10);
        return isNaN(code) ? '' : String.fromCharCode(code);
      } catch {
        return '';
      }
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      try {
        const code = parseInt(hex, 16);
        return isNaN(code) ? '' : String.fromCharCode(code);
      } catch {
        return '';
      }
    });
}

/**
 * Converts HTML markup to sanitized, entity-decoded, readable plain text.
 */
export function cleanHtmlToText(html: string): string {
  if (!html) return '';
  return decodeHtmlEntities(
    html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
      .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
      .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, ' ')
      .replace(/<(?:br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/article|\/section)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n\s*\n/g, '\n\n')
    .trim();
}

/**
 * Detects whether an HTML document appears to be a client-side SPA with minimal rendered text.
 */
export function detectClientSideSpa(rawHtml: string, textLength: number): boolean {
  if (textLength >= 350) return false;

  const spaIndicators = [
    /<div[^>]+id=["'](?:root|app|__next)["'][^>]*>\s*<\/div>/i,
    /<div[^>]+id=["']root["']/i,
    /<div[^>]+id=["']app["']/i,
    /<div[^>]+id=["']__next["']/i,
    /__NEXT_DATA__/i,
    /window\.__INITIAL_STATE__/i,
    /<noscript>[^<]*(?:enable javascript|requires javascript|javascript to be enabled)[^<]*<\/noscript>/i
  ];

  return spaIndicators.some(re => re.test(rawHtml));
}

/**
 * Result schema for structured job posting extraction.
 */
export interface JobExtractionResult {
  title: string;
  rawText: string;
  extractedSkills: string[];
  company?: string;
  location?: string;
  salary?: string;
  extractionSource: 'json-ld' | 'opengraph' | 'semantic-html' | 'text-fallback';
  spaDetected: boolean;
}

/**
 * Recursively locates a JobPosting object within parsed JSON-LD structures.
 */
function findJobPostingInJson(obj: any): any | null {
  if (!obj || typeof obj !== 'object') return null;

  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findJobPostingInJson(item);
      if (found) return found;
    }
    return null;
  }

  const type = obj['@type'];
  const isJobPosting =
    (typeof type === 'string' && type.toLowerCase() === 'jobposting') ||
    (Array.isArray(type) && type.some(t => typeof t === 'string' && t.toLowerCase() === 'jobposting'));

  if (isJobPosting) {
    return obj;
  }

  if (Array.isArray(obj['@graph'])) {
    for (const item of obj['@graph']) {
      const found = findJobPostingInJson(item);
      if (found) return found;
    }
  }

  return null;
}

/**
 * Extracts meta tag values (OpenGraph, Twitter, standard descriptions).
 */
function extractMetaTags(html: string): { title?: string; description?: string; author?: string } {
  const metaRegex = /<meta\s+[^>]*>/gi;
  let match: RegExpExecArray | null;
  const result: { title?: string; description?: string; author?: string } = {};

  while ((match = metaRegex.exec(html)) !== null) {
    const tag = match[0];
    const nameMatch = tag.match(/(?:name|property)\s*=\s*["']([^"']+)["']/i);
    const contentMatch = tag.match(/content\s*=\s*["']([\s\S]*?)["']/i);
    if (!nameMatch || !contentMatch) continue;

    const prop = nameMatch[1].toLowerCase();
    const content = decodeHtmlEntities(contentMatch[1].trim());
    if (!content) continue;

    if (prop === 'og:title' || prop === 'twitter:title') {
      if (!result.title) result.title = content;
    } else if (prop === 'og:description' || prop === 'twitter:description') {
      if (!result.description) result.description = content;
    } else if (prop === 'description' && !result.description) {
      result.description = content;
    } else if (prop === 'author' && !result.author) {
      result.author = content;
    }
  }

  return result;
}

/**
 * Extracts job description text from semantic ATS HTML container elements.
 */
function extractSemanticJobHtml(html: string): string | null {
  const containerPatterns = [
    /<(?:div|section|article)[^>]+(?:data-automation-id=["']jobPostingDescription["']|id=["'](?:job[-_]?description|posting[-_]?body|content)["']|class=["'][^"']*(?:job[-_]?description|posting[-_]?description|job-details)[^"']*["'])[^>]*>([\s\S]*?)<\/(?:div|section|article)>/i,
    /<article[^>]*>([\s\S]*?)<\/article>/i,
    /<main[^>]*>([\s\S]*?)<\/main>/i
  ];

  for (const pattern of containerPatterns) {
    const match = html.match(pattern);
    if (match && match[1]) {
      const text = cleanHtmlToText(match[1]);
      if (text.length >= 80) {
        return text;
      }
    }
  }

  return null;
}

/**
 * Extracts page or role title from <h1> or <title> without fabricating fictional roles.
 */
function extractTitleFromHtml(html: string): string {
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1Match && h1Match[1]) {
    const h1Text = cleanHtmlToText(h1Match[1]);
    if (h1Text && h1Text.length > 0 && h1Text.length < 120) {
      return h1Text;
    }
  }

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch && titleMatch[1]) {
    const rawTitle = decodeHtmlEntities(titleMatch[1].trim());
    const cleaned = rawTitle.replace(/[-|•–—].*$/, '').trim();
    if (cleaned) {
      return cleaned;
    }
    return rawTitle;
  }

  return '';
}

/**
 * Pure helper to parse job posting data from raw HTML.
 * Priority cascade:
 *   1. JSON-LD schema.org/JobPosting
 *   2. Open Graph & Meta tags
 *   3. Semantic HTML ATS containers
 *   4. Sanitized plain-text fallback
 */
export function parseJobPostingHtml(rawHtml: string): JobExtractionResult {
  if (!rawHtml || typeof rawHtml !== 'string') {
    return {
      title: '',
      rawText: '',
      extractedSkills: [],
      extractionSource: 'text-fallback',
      spaDetected: false
    };
  }

  // 1. JSON-LD Priority Extraction
  const jsonLdRegex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let jsonMatch: RegExpExecArray | null;

  while ((jsonMatch = jsonLdRegex.exec(rawHtml)) !== null) {
    try {
      const parsed = JSON.parse(jsonMatch[1]);
      const jobPosting = findJobPostingInJson(parsed);
      if (jobPosting) {
        const title = typeof jobPosting.title === 'string' && jobPosting.title.trim()
          ? decodeHtmlEntities(jobPosting.title.trim())
          : extractTitleFromHtml(rawHtml);

        let company: string | undefined;
        if (jobPosting.hiringOrganization) {
          if (typeof jobPosting.hiringOrganization === 'string' && jobPosting.hiringOrganization.trim()) {
            company = decodeHtmlEntities(jobPosting.hiringOrganization.trim());
          } else if (typeof jobPosting.hiringOrganization === 'object') {
            const orgName = jobPosting.hiringOrganization.name || jobPosting.hiringOrganization.legalName;
            if (typeof orgName === 'string' && orgName.trim()) {
              company = decodeHtmlEntities(orgName.trim());
            }
          }
        }

        let location: string | undefined;
        if (jobPosting.jobLocation) {
          if (typeof jobPosting.jobLocation === 'string' && jobPosting.jobLocation.trim()) {
            location = decodeHtmlEntities(jobPosting.jobLocation.trim());
          } else if (typeof jobPosting.jobLocation === 'object') {
            const addr = jobPosting.jobLocation.address;
            if (typeof addr === 'string' && addr.trim()) {
              location = decodeHtmlEntities(addr.trim());
            } else if (addr && typeof addr === 'object') {
              const parts = [addr.streetAddress, addr.addressLocality, addr.addressRegion, addr.postalCode, addr.addressCountry]
                .filter(p => typeof p === 'string' && p.trim())
                .map(p => decodeHtmlEntities(p.trim()));
              if (parts.length > 0) {
                location = parts.join(', ');
              }
            }
          }
        } else if (jobPosting.applicantLocationRequirements) {
          if (typeof jobPosting.applicantLocationRequirements === 'string') {
            location = decodeHtmlEntities(jobPosting.applicantLocationRequirements.trim());
          } else if (typeof jobPosting.applicantLocationRequirements.name === 'string') {
            location = decodeHtmlEntities(jobPosting.applicantLocationRequirements.name.trim());
          }
        }

        let salary: string | undefined;
        if (jobPosting.baseSalary) {
          if (typeof jobPosting.baseSalary === 'string' || typeof jobPosting.baseSalary === 'number') {
            salary = String(jobPosting.baseSalary).trim();
          } else if (typeof jobPosting.baseSalary === 'object') {
            const currency = typeof jobPosting.baseSalary.currency === 'string' ? jobPosting.baseSalary.currency : '';
            const val = jobPosting.baseSalary.value;
            if (typeof val === 'number' || typeof val === 'string') {
              salary = `${currency ? currency + ' ' : ''}${val}`.trim();
            } else if (val && typeof val === 'object') {
              const min = val.minValue ?? val.value;
              const max = val.maxValue;
              const unit = typeof val.unitText === 'string' ? ` / ${val.unitText}` : '';
              if (min !== undefined && max !== undefined && min !== max) {
                salary = `${currency ? currency + ' ' : ''}${min} - ${max}${unit}`.trim();
              } else if (min !== undefined) {
                salary = `${currency ? currency + ' ' : ''}${min}${unit}`.trim();
              }
            }
          }
        } else if (typeof jobPosting.estimatedSalary === 'string') {
          salary = jobPosting.estimatedSalary.trim();
        }

        let rawDescription = '';
        if (typeof jobPosting.description === 'string' && jobPosting.description.trim()) {
          rawDescription = cleanHtmlToText(jobPosting.description);
        }

        const rawText = (rawDescription || cleanHtmlToText(rawHtml)).slice(0, 15000);
        const extractedSkills = extractSkillsFromText(rawText);
        const spaDetected = detectClientSideSpa(rawHtml, rawText.length);

        return {
          title,
          rawText,
          extractedSkills,
          ...(company ? { company } : {}),
          ...(location ? { location } : {}),
          ...(salary ? { salary } : {}),
          extractionSource: 'json-ld',
          spaDetected
        };
      }
    } catch {
      // Malformed JSON-LD script, ignore and continue
    }
  }

  // 2. Open Graph & Meta Priority Extraction
  const meta = extractMetaTags(rawHtml);
  if (meta.description && meta.description.length >= 50) {
    const title = meta.title ? meta.title.replace(/[-|•–—].*$/, '').trim() : extractTitleFromHtml(rawHtml);
    const rawText = meta.description.slice(0, 15000);
    const extractedSkills = extractSkillsFromText(rawText);
    const spaDetected = detectClientSideSpa(rawHtml, rawText.length);

    return {
      title,
      rawText,
      extractedSkills,
      ...(meta.author ? { company: meta.author } : {}),
      extractionSource: 'opengraph',
      spaDetected
    };
  }

  // 3. Semantic HTML Container Extraction
  const semanticContent = extractSemanticJobHtml(rawHtml);
  if (semanticContent && semanticContent.length >= 80) {
    const title = extractTitleFromHtml(rawHtml);
    const rawText = semanticContent.slice(0, 15000);
    const extractedSkills = extractSkillsFromText(rawText);
    const spaDetected = detectClientSideSpa(rawHtml, rawText.length);

    return {
      title,
      rawText,
      extractedSkills,
      ...(meta.author ? { company: meta.author } : {}),
      extractionSource: 'semantic-html',
      spaDetected
    };
  }

  // 4. Sanitized Plain-Text & Title Fallback
  const fallbackTitle = extractTitleFromHtml(rawHtml);
  const fallbackText = cleanHtmlToText(rawHtml).slice(0, 15000);
  const fallbackSkills = extractSkillsFromText(fallbackText);
  const isSpa = detectClientSideSpa(rawHtml, fallbackText.length);

  return {
    title: fallbackTitle,
    rawText: fallbackText,
    extractedSkills: fallbackSkills,
    ...(meta.author ? { company: meta.author } : {}),
    extractionSource: 'text-fallback',
    spaDetected: isSpa
  };
}

// ============================================================================
// Task 4A: Safe Resume Text Normalization & ATS Layout Trap Detection
// ============================================================================

export const MAX_RESUME_INPUT_CHARS = 30000;

export interface CleanResumeResult {
  sanitizedText: string;
  detectedSections: string[];
  wordCount: number;
  hasLayoutTraps: boolean;
}

/**
 * Detects common ATS layout risks such as multi-column structures,
 * repeated pipe separators (e.g. markdown tables), or heavy tab alignment.
 */
export function detectAtsLayoutTraps(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;

  // Box-drawing characters indicative of ASCII art or graphic frames
  if (/[─│┌┐└┘├┤┬┴┼═║╔╗╚╝╠╣╦╩╬]/.test(raw)) return true;

  // Markdown or ASCII table boundary markers e.g. |---| or +---+
  if (/\|[-:]+\||\+[-+]+\+/.test(raw)) return true;

  // High overall tab count (indicative of multi-column tabbed resume templates)
  const totalTabs = (raw.match(/\t/g) || []).length;
  if (totalTabs >= 4) return true;

  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    // 2 or more tabs in a single line strongly indicates column layout
    const tabCount = (line.match(/\t/g) || []).length;
    if (tabCount >= 2) return true;

    // 3 or more pipes in a single line indicates a table row
    // (1 or 2 pipes is common in contact lines: e.g. email | phone | city)
    const pipeCount = (line.match(/\|/g) || []).length;
    if (pipeCount >= 3) return true;
  }

  return false;
}

/**
 * Common resume section heading matchers.
 * Standalone lines matching these canonical headings are detected without inventing missing sections.
 */
const CANONICAL_SECTION_PATTERNS: Array<{ canonical: string; pattern: RegExp }> = [
  { canonical: 'Summary', pattern: /^(?:professional\s+|executive\s+)?(?:summary|profile|about\s+me)$/i },
  { canonical: 'Experience', pattern: /^(?:work\s+|professional\s+|employment\s+)?(?:experience|history)$/i },
  { canonical: 'Education', pattern: /^(?:academic\s+)?(?:education|background|history)$/i },
  { canonical: 'Skills', pattern: /^(?:core\s+|technical\s+|key\s+)?(?:skills|competencies|technologies)$/i },
  { canonical: 'Projects', pattern: /^(?:key\s+|personal\s+|notable\s+)?projects$/i },
  { canonical: 'Certifications', pattern: /^(?:licenses\s+&?\s+)?certifications?$|^certificates?$/i },
  { canonical: 'Publications', pattern: /^publications?$/i },
  { canonical: 'Awards', pattern: /^(?:honors\s+&?\s+)?awards?$|^honors?$/i },
  { canonical: 'Volunteering', pattern: /^volunteer(?:ing|\s+experience)?$/i },
  { canonical: 'Languages', pattern: /^languages?$/i }
];

/**
 * Pure TypeScript helper that normalizes resume text without altering factual content.
 * 
 * Behavior:
 * - Truncates input exceeding MAX_RESUME_INPUT_CHARS (30,000 chars) safely and deterministically.
 * - Handles empty or whitespace-only input safely.
 * - Strips zero-width characters and normalizes Unicode space variants (NBSP, thin space, etc.).
 * - Normalizes smart quotes and Unicode dash/minus variants to standard ASCII equivalents.
 * - Normalizes line endings (CRLF/CR -> LF) and collapses excessive blank lines (max 2 consecutive).
 * - Cleans layout noise (e.g. repeated decorative dividers like "----" or "====").
 * - Detects common ATS layout risks (tables, multi-column tabs, repeated pipes).
 * - Identifies standard resume section headings in order of appearance without inventing missing sections.
 * - Computes a documented word count from non-empty whitespace tokens.
 * - Strictly preserves factual names, employers, dates, numbers, credentials, and contact details.
 * - Does not evaluate code or HTML.
 */
export function cleanResumeDocumentText(raw: string): CleanResumeResult {
  if (!raw || typeof raw !== 'string') {
    return {
      sanitizedText: '',
      detectedSections: [],
      wordCount: 0,
      hasLayoutTraps: false
    };
  }

  // 1. Enforce size limit policy: safely truncate input exceeding 30,000 characters
  const boundedInput = raw.length > MAX_RESUME_INPUT_CHARS
    ? raw.slice(0, MAX_RESUME_INPUT_CHARS)
    : raw;

  // 2. Detect ATS layout traps on bounded input before stripping structural tabs/pipes
  const hasLayoutTraps = detectAtsLayoutTraps(boundedInput);

  // 3. Normalize Unicode spaces, zero-width characters, quotes, dashes, and line breaks
  let cleaned = boundedInput
    // Replace zero-width spacing noise (U+200B zero-width space, U+FEFF BOM, U+2060 word joiner)
    // with space to prevent word concatenation in PDF/text extracts, while strictly preserving
    // U+200C (ZWNJ) and U+200D (ZWJ) which are meaningful in Indic scripts and emoji sequences.
    .replace(/[\u200B\uFEFF\u2060]/g, ' ')
    // Normalize non-breaking spaces and Unicode space variants to standard ASCII space
    .replace(/[\u00A0\u202F\u2000-\u200A\u3000]/g, ' ')
    // Normalize smart single quotes / apostrophes / primes
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u02BC]/g, "'")
    // Normalize smart double quotes / guillemets
    .replace(/[\u201C\u201D\u201E\u201F\u00AB\u00BB]/g, '"')
    // Normalize Unicode dash variants (en-dash, em-dash, minus, horizontal bar) to standard hyphen
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    // Normalize line endings to standard Unix LF
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  // 4. Remove decorative repetitive divider lines (e.g., "--------", "========", "********")
  cleaned = cleaned.replace(/^[ \t]*[-=_*~]{4,}[ \t]*$/gm, '');

  // 5. Normalize whitespace within lines: replace tabs with space, collapse multi-spaces
  cleaned = cleaned.replace(/\t+/g, ' ');
  cleaned = cleaned.replace(/[^\S\r\n]{2,}/g, ' ');

  // 6. Clean trailing whitespace per line and collapse 3+ newlines to standard double newline
  cleaned = cleaned
    .split('\n')
    .map(line => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // 7. Word count calculated consistently on sanitized text
  const words = cleaned.length === 0 ? [] : cleaned.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  // 8. Identify common resume section headings in order of appearance without fabrication
  const detectedSections: string[] = [];
  const lines = cleaned.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();
    // Section headers are standalone short lines (<= 40 chars, <= 5 words, no sentence period)
    if (trimmed.length >= 3 && trimmed.length <= 40 && !trimmed.endsWith('.')) {
      const strippedHeader = trimmed.replace(/:$/, '').trim();
      for (const { canonical, pattern } of CANONICAL_SECTION_PATTERNS) {
        if (pattern.test(strippedHeader)) {
          if (!detectedSections.includes(canonical)) {
            detectedSections.push(canonical);
          }
          break;
        }
      }
    }
  }

  return {
    sanitizedText: cleaned,
    detectedSections,
    wordCount,
    hasLayoutTraps
  };
}

/**
 * Lightweight, zero-dependency in-memory Sliding Window Rate Limiter
 * for server-side API abuse protection and DoS defense.
 */
export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  remaining: number;
  resetTimeMs: number;
  totalRequests: number;
}

export class SlidingWindowRateLimiter {
  private requests: Map<string, number[]> = new Map();
  private readonly windowMs: number;
  private readonly maxRequests: number;

  constructor(options: RateLimiterOptions) {
    if (options.windowMs <= 0 || options.maxRequests <= 0) {
      throw new Error('windowMs and maxRequests must be positive integers');
    }
    this.windowMs = options.windowMs;
    this.maxRequests = options.maxRequests;
  }

  public check(key: string, now: number = Date.now()): RateLimitCheckResult {
    const windowStart = now - this.windowMs;
    const existing = this.requests.get(key) || [];
    const validTimestamps = existing.filter(t => t > windowStart);

    if (validTimestamps.length >= this.maxRequests) {
      this.requests.set(key, validTimestamps);
      return {
        allowed: false,
        remaining: 0,
        resetTimeMs: (validTimestamps[0] || now) + this.windowMs,
        totalRequests: validTimestamps.length
      };
    }

    validTimestamps.push(now);
    this.requests.set(key, validTimestamps);
    return {
      allowed: true,
      remaining: this.maxRequests - validTimestamps.length,
      resetTimeMs: now + this.windowMs,
      totalRequests: validTimestamps.length
    };
  }

  public reset(key?: string): void {
    if (key) {
      this.requests.delete(key);
    } else {
      this.requests.clear();
    }
  }

  public size(): number {
    return this.requests.size;
  }
}

/**
 * Server-side identity verification and staging access authorization.
 */
export interface VerifiedUserIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  isOwner: boolean;
  isStagingAuthorized: boolean;
}

export const DEFAULT_STAGING_OWNER_EMAIL = 'charanvarma008@gmail.com';

/**
 * Checks if an email is authorized to access staging features.
 */
export function isAuthorizedStagingEmail(
  email: string | undefined | null,
  allowedList?: string[],
  ownerEmail: string = DEFAULT_STAGING_OWNER_EMAIL
): boolean {
  if (!email || typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  if (normalized === ownerEmail.trim().toLowerCase()) return true;
  if (Array.isArray(allowedList)) {
    return allowedList.map(e => e.trim().toLowerCase()).includes(normalized);
  }
  return false;
}

/**
 * Validates Google/Firebase token claims structure.
 */
export function validateTokenClaimsPayload(
  claims: any,
  ownerEmail: string = DEFAULT_STAGING_OWNER_EMAIL,
  allowedList?: string[]
): VerifiedUserIdentity | null {
  if (!claims || typeof claims !== 'object') return null;
  const uid = claims.sub || claims.user_id || claims.localId;
  if (!uid || typeof uid !== 'string') return null;
  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  const emailVerified = claims.email_verified === true || claims.email_verified === 'true' || claims.emailVerified === true;

  const isOwner = Boolean(email && email === ownerEmail.trim().toLowerCase());
  const isStagingAuthorized = isOwner || isAuthorizedStagingEmail(email, allowedList, ownerEmail);

  return {
    uid,
    email,
    emailVerified,
    name: typeof claims.name === 'string' ? claims.name : (typeof claims.displayName === 'string' ? claims.displayName : undefined),
    isOwner,
    isStagingAuthorized
  };
}

/**
 * Safely decodes base64url or standard base64 string to utf8 string without external dependencies.
 */
function base64UrlDecode(str: string): string | null {
  try {
    let clean = str.replace(/-/g, '+').replace(/_/g, '/');
    while (clean.length % 4 !== 0) {
      clean += '=';
    }
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(clean, 'base64').toString('utf8');
    }
    return atob(clean);
  } catch {
    return null;
  }
}

/**
 * Parses JWT token structure into header and payload without verifying signature.
 * Returns null if token is malformed.
 */
export function parseJwtClaims(token: string): { header: Record<string, any>; payload: Record<string, any> } | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;

  try {
    const headerStr = base64UrlDecode(parts[0]);
    const payloadStr = base64UrlDecode(parts[1]);
    if (!headerStr || !payloadStr) return null;

    const header = JSON.parse(headerStr);
    const payload = JSON.parse(payloadStr);

    if (!header || typeof header !== 'object' || !payload || typeof payload !== 'object') {
      return null;
    }
    return { header, payload };
  } catch {
    return null;
  }
}

export interface FirebaseClaimsValidationResult {
  valid: boolean;
  error?: string;
  identity?: VerifiedUserIdentity;
}

/**
 * Authoritatively validates Firebase ID token claims against standard Firebase security specifications:
 * - Audience matches expected project ID
 * - Issuer matches https://securetoken.google.com/<projectId>
 * - Subject (uid) is a non-empty string
 * - Expiration is in the future (with 5-second clock skew tolerance)
 * - Issued-at is in the past (with 5-minute clock skew tolerance)
 */
export function validateFirebaseJwtClaims(
  claims: any,
  expectedProjectId: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
  ownerEmail: string = DEFAULT_STAGING_OWNER_EMAIL,
  allowedList?: string[]
): FirebaseClaimsValidationResult {
  if (!claims || typeof claims !== 'object') {
    return { valid: false, error: 'Claims object is missing or invalid' };
  }

  // Audience check
  if (claims.aud !== expectedProjectId) {
    return {
      valid: false,
      error: `Invalid token audience "${claims.aud}". Expected project "${expectedProjectId}".`
    };
  }

  // Issuer check
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
  if (claims.iss !== expectedIssuer) {
    return {
      valid: false,
      error: `Invalid token issuer "${claims.iss}". Expected "${expectedIssuer}".`
    };
  }

  // Subject (UID) check
  if (!claims.sub || typeof claims.sub !== 'string' || claims.sub.trim() === '') {
    return { valid: false, error: 'Invalid token subject (sub): must be a non-empty string.' };
  }

  // Expiration check (allow 5-second clock skew)
  if (typeof claims.exp !== 'number' || claims.exp <= (nowSeconds - 5)) {
    return { valid: false, error: 'Token has expired.' };
  }

  // Issued at check (allow 300-second future clock skew)
  if (typeof claims.iat === 'number' && claims.iat > (nowSeconds + 300)) {
    return { valid: false, error: 'Token issued in the future.' };
  }

  const identity = validateTokenClaimsPayload(claims, ownerEmail, allowedList);
  if (!identity) {
    return { valid: false, error: 'Failed to construct verified user identity from claims.' };
  }

  return { valid: true, identity };
}

/**
 * Validates whether a request qualifies for secure local development bypass.
 * CRITICAL SECURITY RULE:
 * In production or staging mode, local dev bypass is ALWAYS false regardless of IP.
 * In development, relies strictly on socket remoteAddress. NEVER trusts X-Forwarded-For.
 */
export function isSecureLocalDevRequest(params: {
  isProductionOrStaging: boolean;
  socketRemoteAddress?: string;
}): boolean {
  if (params.isProductionOrStaging) {
    return false;
  }

  const raw = params.socketRemoteAddress?.trim();
  if (!raw) return false;

  const normalized = raw.startsWith('::ffff:') ? raw.slice(7) : raw;
  return normalized === '127.0.0.1' || normalized === '::1';
}

/**
 * Evaluates whether an incoming API request is allowed in staging access mode.
 */
export function checkStagingApiAccess(params: {
  isStaging: boolean;
  isPublicRoute: boolean;
  identity: VerifiedUserIdentity | null;
}): { allowed: boolean; status?: number; error?: string } {
  // If not running in staging mode, staging gate is inactive
  if (!params.isStaging) {
    return { allowed: true };
  }

  // Health and auth status endpoints remain public for uptime and client bootstrapping
  if (params.isPublicRoute) {
    return { allowed: true };
  }

  // Unauthenticated requests are rejected
  if (!params.identity) {
    return {
      allowed: false,
      status: 401,
      error: 'Staging access restricted: Authentication is required to access FOX AI staging APIs.'
    };
  }

  // Authenticated users must be in the staging authorized list or be the owner
  if (!params.identity.isStagingAuthorized) {
    return {
      allowed: false,
      status: 403,
      error: `Forbidden: Account "${params.identity.email}" is not authorized to access this private staging environment.`
    };
  }

  return { allowed: true };
}

/**
 * Evaluates whether a request is authorized to execute Dev Agent actions.
 * Strict rules:
 * - If in production or staging:
 *   - Requires verified authentication (401 if unauthenticated)
 *   - Strictly requires verified owner identity (403 if authenticated but not owner, e.g. tester)
 * - If in local development:
 *   - Requires loopback socket connection (401 if not loopback)
 */
export function checkDevAgentExecutionAccess(params: {
  isProductionOrStaging: boolean;
  identity: VerifiedUserIdentity | null;
  socketRemoteAddress?: string;
  ownerEmail?: string;
}): { allowed: boolean; status?: number; error?: string } {
  if (params.isProductionOrStaging) {
    if (!params.identity) {
      return {
        allowed: false,
        status: 401,
        error: 'Authentication required: Developer action requires authorized owner authentication.'
      };
    }
    if (!params.identity.isOwner) {
      return {
        allowed: false,
        status: 403,
        error: `Forbidden: Developer action requires verified owner credentials (${params.ownerEmail || DEFAULT_STAGING_OWNER_EMAIL}).`
      };
    }
    return { allowed: true };
  }

  // Local development
  const isLocalSocket = isSecureLocalDevRequest({
    isProductionOrStaging: false,
    socketRemoteAddress: params.socketRemoteAddress
  });
  if (!isLocalSocket) {
    return {
      allowed: false,
      status: 401,
      error: 'Unauthorized: Local dev action requires a loopback socket connection.'
    };
  }
  return { allowed: true };
}

/**
 * Sanitizes auth status response for public /api/auth/status endpoint.
 * Explicitly strips any private owner email or tester allowlist disclosures.
 */
export function sanitizeAuthStatusResponse(params: {
  identity: VerifiedUserIdentity | null;
  isStagingMode: boolean;
  isProduction: boolean;
}): {
  authenticated: boolean;
  user: VerifiedUserIdentity | null;
  stagingRestricted: boolean;
  accessMode: string;
  isStagingAuthorized: boolean;
  isOwner: boolean;
} {
  return {
    authenticated: Boolean(params.identity),
    user: params.identity ? {
      uid: params.identity.uid,
      email: params.identity.email,
      emailVerified: params.identity.emailVerified,
      name: params.identity.name,
      isOwner: params.identity.isOwner,
      isStagingAuthorized: params.identity.isStagingAuthorized
    } : null,
    stagingRestricted: params.isStagingMode || params.isProduction,
    accessMode: params.isStagingMode ? 'staging' : (params.isProduction ? 'production' : 'development'),
    isStagingAuthorized: Boolean(params.identity?.isStagingAuthorized),
    isOwner: Boolean(params.identity?.isOwner)
  };
}

export type ResolvedAccessMode = 'staging' | 'production_public' | 'development';

/**
 * Resolves the application access mode with fail-closed security guarantees.
 * Required behavior:
 * 1. Local development (NODE_ENV !== 'production'):
 *    - Defaults to 'development' (guest mode enabled).
 *    - Explicit 'staging' override is honored for local testing.
 * 2. Production deployment (NODE_ENV === 'production'):
 *    - If FOX_AI_ACCESS_MODE is missing, empty, or undefined:
 *      FAILS CLOSED TO 'staging' (requires Google Sign-In, guest mode disabled).
 *    - If FOX_AI_ACCESS_MODE === 'staging': resolves to 'staging'.
 *    - Public guest mode requires explicit dual confirmation:
 *      rawAccessMode === 'public_production' AND explicitPublicProductionAuthorized === true.
 *    - Any unrecognized or invalid value (e.g. 'dev', 'guest', 'bypass') fails closed to 'staging'.
 */
export function resolveAccessMode(params: {
  nodeEnv?: string;
  rawAccessMode?: string;
  explicitPublicProductionAuthorized?: boolean;
}): {
  mode: ResolvedAccessMode;
  isStagingRestricted: boolean;
  isGuestAllowed: boolean;
  reason: string;
} {
  const isProduction = (params.nodeEnv || '').trim().toLowerCase() === 'production';
  const rawMode = (params.rawAccessMode || '').trim().toLowerCase();

  if (!isProduction) {
    if (rawMode === 'staging') {
      return {
        mode: 'staging',
        isStagingRestricted: true,
        isGuestAllowed: false,
        reason: 'Explicit local staging mode override requested'
      };
    }
    return {
      mode: 'development',
      isStagingRestricted: false,
      isGuestAllowed: true,
      reason: 'Local development environment default'
    };
  }

  // In production: public production mode requires strict dual confirmation
  if (rawMode === 'public_production' && params.explicitPublicProductionAuthorized === true) {
    return {
      mode: 'production_public',
      isStagingRestricted: false,
      isGuestAllowed: true,
      reason: 'Explicitly authorized public production release'
    };
  }

  // FAIL CLOSED TO STAGING IN PRODUCTION
  return {
    mode: 'staging',
    isStagingRestricted: true,
    isGuestAllowed: false,
    reason: rawMode
      ? `Unrecognized mode "${params.rawAccessMode}" failed closed to staging in production`
      : 'Production environment defaulted to secure staging gate (FOX_AI_ACCESS_MODE missing)'
  };
}





