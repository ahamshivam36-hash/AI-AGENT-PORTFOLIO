import dns from "node:dns/promises";
import net from "node:net";

export interface DnsAddressRecord {
  address: string;
  family: number;
}

export type DnsLookupFn = (hostname: string) => Promise<DnsAddressRecord[]>;

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa", ".lan"];
const BLOCKED_EXACT_HOSTS = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata",
  "instance-data",
]);

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    value = ((value << 8) | octet) >>> 0;
  }
  return value;
}

function isPrivateIpv4Int(n: number): boolean {
  const a = (n >>> 24) & 0xff;
  const b = (n >>> 16) & 0xff;
  const c = (n >>> 8) & 0xff;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // 192.0.0.0/24 & TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved 240.0.0.0/4
  return false;
}

function expandIpv6(ip: string): number[] | null {
  const zoneIdx = ip.indexOf("%");
  const clean = zoneIdx === -1 ? ip : ip.slice(0, zoneIdx);

  let working = clean.toLowerCase();
  const lastColon = working.lastIndexOf(":");
  if (lastColon !== -1 && working.slice(lastColon + 1).includes(".")) {
    const v4Part = working.slice(lastColon + 1);
    const v4Int = ipv4ToInt(v4Part);
    if (v4Int === null) return null;
    const hi = ((v4Int >>> 16) & 0xffff).toString(16);
    const lo = (v4Int & 0xffff).toString(16);
    working = `${working.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const halves = working.split("::");
  if (halves.length > 2) return null;

  const parseGroups = (seg: string): number[] | null => {
    if (!seg) return [];
    const items = seg.split(":");
    const out: number[] = [];
    for (const item of items) {
      if (!/^[0-9a-f]{1,4}$/.test(item)) return null;
      out.push(Number.parseInt(item, 16));
    }
    return out;
  };

  if (halves.length === 1) {
    const groups = parseGroups(halves[0]);
    return groups && groups.length === 8 ? groups : null;
  }

  const left = parseGroups(halves[0]);
  const right = parseGroups(halves[1]);
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

/**
 * Returns true if an IPv4 or IPv6 address belongs to loopback, private, link-local,
 * carrier-grade NAT, multicast, documentation, or unspecified address space.
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const n = ipv4ToInt(ip);
    return n === null ? true : isPrivateIpv4Int(n);
  }
  if (version === 6) {
    const groups = expandIpv6(ip);
    if (!groups) return true;

    const allZero = groups.every((g) => g === 0);
    if (allZero) return true; // ::

    const isLoopback = groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1;
    if (isLoopback) return true; // ::1

    // IPv4-mapped (::ffff:a.b.c.d) or IPv4-compatible (::a.b.c.d)
    const isV4Mapped =
      groups[0] === 0 &&
      groups[1] === 0 &&
      groups[2] === 0 &&
      groups[3] === 0 &&
      groups[4] === 0 &&
      (groups[5] === 0xffff || groups[5] === 0);
    if (isV4Mapped) {
      const v4Int = ((groups[6] << 16) | groups[7]) >>> 0;
      return isPrivateIpv4Int(v4Int);
    }

    if ((groups[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((groups[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((groups[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    if (groups[0] === 0x2001 && groups[1] === 0x0db8) return true; // 2001:db8::/32 docs
    return false;
  }
  return true;
}

function stripRawAuthorityHost(rawUrl: string): string {
  const match = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/([^/?#]+)/.exec(rawUrl.trim());
  if (!match) return "";
  let authority = match[1];
  const atIndex = authority.lastIndexOf("@");
  if (atIndex !== -1) authority = authority.slice(atIndex + 1);
  if (authority.startsWith("[")) {
    const endBracket = authority.indexOf("]");
    return endBracket === -1 ? authority : authority.slice(1, endBracket);
  }
  const colonIdx = authority.indexOf(":");
  return colonIdx === -1 ? authority : authority.slice(0, colonIdx);
}

function looksLikeNonCanonicalIpv4(host: string): boolean {
  if (!host) return false;
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return true;
  if (/^\d+\.\d+(\.\d+)?$/.test(host)) return true; // shorthand 127.1 or 127.0.1
  const parts = host.split(".");
  if (parts.length === 4 && parts.every((p) => /^(0x[0-9a-f]+|0\d+|\d+)$/i.test(p))) {
    // Reject hex or leading-zero octal octets explicitly
    if (parts.some((p) => /^0x/i.test(p) || (p.length > 1 && p.startsWith("0")))) {
      return true;
    }
  }
  return false;
}

export type UrlValidationResult = { ok: true; url: URL } | { ok: false; reason: string };

export function validateUrlSync(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, reason: "Empty URL is not allowed." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: "Malformed URL." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, reason: `Unsupported protocol: ${parsed.protocol}` };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: "URLs containing embedded credentials are blocked." };
  }

  const rawHost = stripRawAuthorityHost(trimmed).toLowerCase().replace(/\.+$/, "");
  if (looksLikeNonCanonicalIpv4(rawHost)) {
    return { ok: false, reason: "Non-canonical IPv4 host encoding is blocked." };
  }

  let hostname = parsed.hostname.toLowerCase();
  if (hostname.startsWith("[") && hostname.endsWith("]")) {
    hostname = hostname.slice(1, -1);
  }
  const cleanHost = hostname.replace(/\.+$/, "");

  if (!cleanHost) {
    return { ok: false, reason: "URL has no valid hostname." };
  }

  if (BLOCKED_EXACT_HOSTS.has(cleanHost)) {
    return { ok: false, reason: `Blocked local/internal host: ${cleanHost}` };
  }

  for (const suffix of BLOCKED_HOST_SUFFIXES) {
    if (cleanHost.endsWith(suffix)) {
      return { ok: false, reason: `Blocked local/internal domain: ${cleanHost}` };
    }
  }

  const ipType = net.isIP(cleanHost);
  if (ipType !== 0) {
    if (isPrivateOrReservedIp(cleanHost)) {
      return { ok: false, reason: `Blocked private or reserved IP address: ${cleanHost}` };
    }
    return { ok: true, url: parsed };
  }

  if (!cleanHost.includes(".")) {
    return { ok: false, reason: `Single-label hostname blocked: ${cleanHost}` };
  }

  return { ok: true, url: parsed };
}

const defaultLookup: DnsLookupFn = async (hostname) => {
  return dns.lookup(hostname, { all: true, verbatim: true });
};

/**
 * Validates syntax, protocol, hostname rules, and resolved DNS IP addresses
 * to prevent SSRF against localhost, LAN, link-local metadata, or private ranges.
 */
export async function validatePublicUrl(
  rawUrl: string,
  lookupFn: DnsLookupFn = defaultLookup
): Promise<UrlValidationResult> {
  const syncResult = validateUrlSync(rawUrl);
  if (!syncResult.ok) return syncResult;

  let host = syncResult.url.hostname.toLowerCase().replace(/\.+$/, "");
  if (host.startsWith("[") && host.endsWith("]")) {
    host = host.slice(1, -1);
  }

  if (net.isIP(host) !== 0) {
    return syncResult;
  }

  let records: DnsAddressRecord[];
  try {
    records = await lookupFn(host);
  } catch {
    return { ok: false, reason: `Hostname could not be resolved: ${host}` };
  }

  if (!records || records.length === 0) {
    return { ok: false, reason: `DNS returned no records for: ${host}` };
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      return {
        ok: false,
        reason: `Hostname ${host} resolved to blocked private/reserved IP ${record.address}.`,
      };
    }
  }

  return syncResult;
}
