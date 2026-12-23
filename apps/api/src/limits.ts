import { isIP } from "node:net";

// Only the free service is known to sit behind Render. Use the nearest appended
// address. Never enable global Express proxy trust or accept the leftmost claim.
export function clientKey(
  peer: string | undefined,
  forwarded: string | undefined,
  render: boolean,
) {
  const last = render ? forwarded?.split(",").at(-1)?.trim() : undefined;
  const ip = last && isIP(last) ? last : peer;
  if (!ip || !isIP(ip) || ip.includes("%")) return "unknown";
  if (isIP(ip) === 4) return ip;
  // Normalize IPv6 spelling and collapse privacy addresses within the same /64.
  const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  const mapped = /^::ffff:([a-f0-9]+):([a-f0-9]+)$/.exec(canonical);
  if (mapped) {
    return mapped
      .slice(1)
      .flatMap((part) => {
        const value = Number.parseInt(part, 16);
        return [value >> 8, value & 255];
      })
      .join(".");
  }
  const [prefix = "", suffix = ""] = canonical.split("::");
  const left = prefix ? prefix.split(":") : [];
  const right = suffix ? suffix.split(":") : [];
  return [...left, ...Array(8 - left.length - right.length).fill("0"), ...right]
    .slice(0, 4)
    .join(":");
}

const budgets = { auth: 60, write: 60, source: 60, read: 240, health: 120 };
type Bucket = keyof typeof budgets;
function bucket(path: string, method: string): Bucket | undefined {
  if (path.startsWith("/health/")) return "health";
  if (!path.startsWith("/api/")) return;
  if (path.startsWith("/api/v1/auth/")) return "auth";
  if (method !== "GET" && method !== "HEAD") return "write";
  if (/^\/api\/v1\/(sources|me\/activity\/[^/]+\/source)\/?$/.test(path)) return "source";
  return "read";
}

const minute = 60_000;
type Window = { until: number; count: number };

// Fixed expiry and insertion order let cleanup stop at the first live entry.
// At capacity, share an overflow budget per route class instead of evicting active clients.
export class RequestLimits {
  private readonly windows = new Map<string, Window>();
  private readonly overflow = new Map<Bucket, Window>();
  constructor(private readonly capacity = 10000) {}

  retryAfter(path: string, method: string, client: string, now = performance.now()) {
    const group = bucket(path.toLowerCase(), method);
    if (!group) return 0;
    for (const [key, entry] of this.windows) {
      if (entry.until > now) break;
      this.windows.delete(key);
    }
    const key = `${group}/${client}`;
    let entry = this.windows.get(key);
    if (!entry) {
      if (this.windows.size < this.capacity) {
        entry = { count: 0, until: now + minute };
        this.windows.set(key, entry);
      } else {
        entry = this.overflow.get(group);
        if (!entry || entry.until <= now) {
          entry = { count: 0, until: now + minute };
          this.overflow.set(group, entry);
        }
      }
    }
    if (++entry.count <= budgets[group]) return 0;
    return Math.ceil((entry.until - now) / 1000);
  }
}
