// checks used to stop rendered pages from reaching private or internal network addresses.
// note: this checks the hostname text only. a public domain that resolves to a private ip is not caught.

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

  // 2. ipv6 loopback, link-local, unique-local, or ipv4-mapped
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
