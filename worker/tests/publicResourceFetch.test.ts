import { test } from "node:test";
import assert from "node:assert/strict";
import { isBlockedAddress, isBlockedHost } from "../src/blockedHosts";
import { BlockedResourceError, fetchPublicResource } from "../src/publicResourceFetch";

test("blocks every non-public ip address, also inside ipv6 forms", () => {
  for (const address of [
    "127.0.0.1",
    "10.1.2.3",
    "172.31.255.255",
    "192.168.0.10",
    "169.254.169.254",
    "100.100.100.200",
    "0.0.0.0",
    "198.18.0.1",
    "224.0.0.1",
    "255.255.255.255",
    "::1",
    "::",
    "fd12:3456::1",
    "fc00::1",
    "fe80::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:169.254.169.254",
    "64:ff9b::a00:1",
    "2002:c0a8:0101::1",
    "[::1]",
    "not an ip",
  ]) {
    assert.equal(isBlockedAddress(address), true, address);
  }
});

test("allows public ip addresses", () => {
  for (const address of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8", "2002:0808:0808::1"]) {
    assert.equal(isBlockedAddress(address), false, address);
  }
});

test("the name check now catches every private ipv6 form too", () => {
  for (const host of ["fd12::1", "[fd12::1]", "::ffff:10.0.0.1", "fe80::abcd"]) {
    assert.equal(isBlockedHost(host), true, host);
  }
});

const refuses = (promise: Promise<unknown>) =>
  assert.rejects(promise, (error) => error instanceof BlockedResourceError);

test("refuses a public looking name that points to a private address", async () => {
  const resolveName = async () => [{ address: "10.0.0.5", family: 4 }];
  await refuses(fetchPublicResource("https://looks-public.example/logo.png", { resolveName }));
});

test("refuses when any one of several addresses is private", async () => {
  const resolveName = async () => [
    { address: "93.184.216.34", family: 4 },
    { address: "::ffff:127.0.0.1", family: 6 },
  ];
  await refuses(fetchPublicResource("https://mixed.example/logo.png", { resolveName }));
});

test("refuses plain http, private ips and internal names before any lookup", async () => {
  let lookups = 0;
  const resolveName = async () => {
    lookups++;
    return [{ address: "93.184.216.34", family: 4 }];
  };
  await refuses(fetchPublicResource("http://example.com/logo.png", { resolveName }));
  await refuses(fetchPublicResource("https://127.0.0.1/logo.png", { resolveName }));
  await refuses(fetchPublicResource("https://[::ffff:a9fe:a9fe]/latest/meta-data", { resolveName }));
  await refuses(fetchPublicResource("https://metadata.google.internal/", { resolveName }));
  assert.equal(lookups, 0);
});
