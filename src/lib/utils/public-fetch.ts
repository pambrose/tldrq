import { lookup } from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { Agent, buildConnector, fetch as undiciFetch } from "undici";

// Bookmarked URLs come from users, and the server shares a private network with the
// database. This fetch connects only to public addresses. The check is made on each
// connection, so it also covers redirects and names that resolve to a private address.

const blocked = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(address, prefix, "ipv4");
}

// Global IPv6 addresses are all in 2000::/3. Inside it, 6to4 and Teredo can wrap an IPv4 address.
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const wrappedV4 = new BlockList();
wrappedV4.addSubnet("2002::", 16, "ipv6");
wrappedV4.addSubnet("2001::", 32, "ipv6");

export function isPublicAddress(address: string): boolean {
  switch (isIP(address)) {
    case 4:
      return !blocked.check(address, "ipv4");
    case 6:
      return globalV6.check(address, "ipv6") && !wrappedV4.check(address, "ipv6");
    default:
      return false;
  }
}

class PrivateAddressError extends Error {
  constructor(host: string) {
    super(`${host} is not a public address`);
  }
}

/** A fetch that connects only to addresses `isAllowed` accepts. */
export function createGuardedFetch(isAllowed: (address: string) => boolean) {
  const guardedLookup: LookupFunction = (hostname, options, callback) => {
    lookup(hostname, { ...options, all: true }, (err, addresses) => {
      if (err) return callback(err, "", 0);
      if (addresses.length === 0 || !addresses.every((a) => isAllowed(a.address))) {
        return callback(new PrivateAddressError(hostname), "", 0);
      }
      if (options.all) return callback(null, addresses);
      callback(null, addresses[0].address, addresses[0].family);
    });
  };

  const connect = buildConnector({ timeout: 5000, lookup: guardedLookup });

  const dispatcher = new Agent({
    connect(options, callback) {
      // A literal IP address is connected to without a lookup, so check it here.
      const host = options.hostname.replace(/^\[|\]$/g, "");
      if (isIP(host) && !isAllowed(host)) return callback(new PrivateAddressError(host), null);
      connect(options, callback);
    },
  });

  return async (
    url: string,
    init: { headers?: Record<string, string>; signal?: AbortSignal } = {}
  ): Promise<Response> => (await undiciFetch(url, { ...init, dispatcher })) as unknown as Response;
}

export const publicFetch = createGuardedFetch(isPublicAddress);
