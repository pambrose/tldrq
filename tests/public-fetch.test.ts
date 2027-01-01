import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { createGuardedFetch, isPublicAddress, publicFetch } from "@/lib/utils/public-fetch";

let port: number;
let hits = 0;
const server = createServer((req, res) => {
  if (req.url === "/redirect") {
    res.writeHead(302, { Location: `http://[::1]:${port}/` }).end();
    return;
  }
  hits++;
  res.end("internal");
});

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, () => resolve()));
  port = (server.address() as { port: number }).port;
});
after(() => server.close());

test("tells public addresses from private ones", () => {
  for (const ip of ["8.8.8.8", "1.1.1.1", "172.15.0.1", "172.32.0.1", "100.63.0.1", "2606:4700::1111", "2a00:1450::1"]) {
    assert.equal(isPublicAddress(ip), true, ip);
  }
  for (const ip of [
    "0.0.0.0", "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254",
    "100.64.0.1", "224.0.0.1", "255.255.255.255", "::", "::1", "fd12:3456::1", "fe80::1", "ff02::1",
    "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:0:1::", "localhost", "",
  ]) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
});

test("refuses private addresses, however they're written", async () => {
  for (const host of ["127.0.0.1", "localhost", "[::1]", "2130706433", "0x7f.1", "0", "[::ffff:127.0.0.1]"]) {
    await assert.rejects(publicFetch(`http://${host}:${port}/`), (err: Error) => {
      assert.match(String(err.cause), /not a public address/, host);
      return true;
    });
  }
  assert.equal(hits, 0);
});

test("checks the address again after a redirect", async () => {
  hits = 0;
  // Stands in for a public site that redirects to a private address
  const guardedFetch = createGuardedFetch((address) => address === "127.0.0.1");
  assert.equal(await (await guardedFetch(`http://127.0.0.1:${port}/`)).text(), "internal");
  await assert.rejects(guardedFetch(`http://127.0.0.1:${port}/redirect`), (err: Error) => {
    assert.match(String(err.cause), /::1 is not a public address/);
    return true;
  });
  assert.equal(hits, 1);
});
