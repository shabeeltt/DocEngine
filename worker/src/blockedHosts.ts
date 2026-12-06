// checks used to stop rendered pages from reaching private or internal network addresses.
// isBlockedHost looks at the name in the link, isBlockedAddress at the ip a name resolves to.
// both are used: see publicResourceFetch.ts, which connects only to an address that passed.

import { BlockList, isIP } from "net";

// every range that is not the public internet: private, loopback, link-local (cloud metadata),
// carrier nat, documentation, benchmarking, multicast and reserved
const blockedRanges = new BlockList();
[
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
].forEach(([net, prefix]) => blockedRanges.addSubnet(net as string, prefix as number, "ipv4"));
[
  ["::", 128],
  ["::1", 128],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
].forEach(([net, prefix]) => blockedRanges.addSubnet(net as string, prefix as number, "ipv6"));

// ipv6 forms that carry an ipv4 address inside: mapped (::ffff:a.b.c.d), nat64 (64:ff9b::) and 6to4 (2002::)
function embeddedIpv4(address: string): string | null {
  const groups = expandIpv6(address);
  if (!groups) return null;
  const toIpv4 = (high: number, low: number) => `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
  const isZero = (from: number, to: number) => groups.slice(from, to).every((g) => g === 0);
  if (isZero(0, 5) && groups[5] === 0xffff) return toIpv4(groups[6], groups[7]);
  if (groups[0] === 0x64 && groups[1] === 0xff9b && isZero(2, 6)) return toIpv4(groups[6], groups[7]);
  if (groups[0] === 0x2002) return toIpv4(groups[1], groups[2]);
  return null;
}

// "::ffff:7f00:1" or "::ffff:127.0.0.1" to eight 16 bit numbers
function expandIpv6(address: string): number[] | null {
  let text = address.toLowerCase().split("%")[0];
  const dotted = text.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const parts = dotted[1].split(".").map(Number);
    text = text.slice(0, -dotted[1].length) + `${((parts[0] << 8) | parts[1]).toString(16)}:${((parts[2] << 8) | parts[3]).toString(16)}`;
  }
  const [head, tail] = text.split("::");
  const headGroups = head ? head.split(":") : [];
  const tailGroups = tail ? tail.split(":") : [];
  const missing = 8 - headGroups.length - tailGroups.length;
  if (text.includes("::") ? missing < 1 : missing !== 0) return null;
  const all = [...headGroups, ...Array(text.includes("::") ? missing : 0).fill("0"), ...tailGroups];
  const numbers = all.map((g) => parseInt(g, 16));
  return numbers.every((n) => !isNaN(n) && n >= 0 && n <= 0xffff) ? numbers : null;
}

// true for any ip address that is not on the public internet. anything that is not an ip is blocked too.
export function isBlockedAddress(address: string): boolean {
  const clean = address.trim().replace(/^\[|\]$/g, "");
  const version = isIP(clean);
  if (version === 4) return blockedRanges.check(clean, "ipv4");
  if (version === 6) {
    const inner = embeddedIpv4(clean);
    if (inner) return isBlockedAddress(inner);
    return blockedRanges.check(clean, "ipv6");
  }
  return true;
}

// helper to detect private, loopback, link-local, or cloud metadata hosts (ssrf guard)
export function isBlockedHost(host: string): boolean {
  const cleanHost = host.toLowerCase().trim().replace(/^\[|\]$/g, "");

  // 1. localhost and internal domain names
  if (
    cleanHost === "localhost" ||
    cleanHost === "metadata" ||
    cleanHost === "metadata.google.internal" ||
    cleanHost === "instance-data" ||
    cleanHost.endsWith(".local") ||
    cleanHost.endsWith(".internal") ||
    cleanHost.endsWith(".lan") ||
    cleanHost.endsWith(".corp") ||
    cleanHost.endsWith(".home") ||
    cleanHost.endsWith(".arpa")
  ) {
    return true;
  }

  // 2. a plain ip address: checked against the full list of non-public ranges
  if (isIP(cleanHost)) return isBlockedAddress(cleanHost);
  if (
    cleanHost === "::1" ||
    cleanHost === "0:0:0:0:0:0:0:1" ||
    cleanHost === "::" ||
    cleanHost.startsWith("fe80:") ||
    cleanHost.startsWith("fc00:") ||
    cleanHost.startsWith("fd00:") ||
    cleanHost.startsWith("::ffff:")
  ) {
    return true;
  }

  // 3. parse numeric or hex integer addresses (e.g. 2130706433 or 0x7f000001)
  let numericIp: number | null = null;
  if (/^\d+$/.test(cleanHost)) {
    numericIp = parseInt(cleanHost, 10);
  } else if (/^0x[0-9a-f]+$/i.test(cleanHost)) {
    numericIp = parseInt(cleanHost, 16);
  }

  if (numericIp !== null && !isNaN(numericIp)) {
    const octet1 = (numericIp >>> 24) & 255;
    const octet2 = (numericIp >>> 16) & 255;
    const octet3 = (numericIp >>> 8) & 255;
    const octet4 = numericIp & 255;
    return isPrivateIpv4(octet1, octet2, octet3, octet4);
  }

  // 4. standard dotted-decimal ipv4 addresses (including octal/hex segments)
  const ipv4Parts = cleanHost.split(".");
  if (ipv4Parts.length === 4) {
    const octets = ipv4Parts.map((part) => {
      if (part.startsWith("0x") || part.startsWith("0X")) return parseInt(part, 16);
      if (part.startsWith("0") && part.length > 1) return parseInt(part, 8);
      return parseInt(part, 10);
    });

    if (octets.every((o) => !isNaN(o) && o >= 0 && o <= 255)) {
      return isPrivateIpv4(octets[0], octets[1], octets[2], octets[3]);
    }
  }

  return false;
}

// helper to check if ipv4 octets fall within rfc1918, loopback, or cloud metadata ranges
export function isPrivateIpv4(o1: number, o2: number, o3: number, o4: number): boolean {
  // 0.0.0.0/8
  if (o1 === 0) return true;
  // 127.0.0.0/8 (loopback)
  if (o1 === 127) return true;
  // 10.0.0.0/8 (rfc 1918 private)
  if (o1 === 10) return true;
  // 172.16.0.0/12 (rfc 1918 private: 172.16.0.0 - 172.31.255.255)
  if (o1 === 172 && o2 >= 16 && o2 <= 31) return true;
  // 192.168.0.0/16 (rfc 1918 private)
  if (o1 === 192 && o2 === 168) return true;
  // 169.254.0.0/16 (link-local, cloud metadata 169.254.169.254)
  if (o1 === 169 && o2 === 254) return true;
  // 100.64.0.0/10 (cgnat / alibaba metadata 100.100.100.200: 100.64.0.0 - 100.127.255.255)
  if (o1 === 100 && o2 >= 64 && o2 <= 127) return true;
  // 224.0.0.0/4 (multicast)
  if (o1 >= 224 && o1 <= 239) return true;
  // 240.0.0.0/4 (reserved)
  if (o1 >= 240) return true;

  return false;
}
