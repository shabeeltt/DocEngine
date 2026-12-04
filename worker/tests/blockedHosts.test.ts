import { test } from "node:test";
import assert from "node:assert/strict";
import { isBlockedHost } from "../src/blockedHosts";

test("blocks local and private addresses", () => {
  for (const host of [
    "localhost",
    "127.0.0.1",
    "10.0.0.5",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "[::1]",
    "metadata.google.internal",
    "2130706433",
    "0x7f000001",
  ]) {
    assert.equal(isBlockedHost(host), true, host);
  }
});

test("allows public hosts", () => {
  for (const host of ["example.com", "8.8.8.8", "172.32.0.1", "cdn.jsdelivr.net"]) {
    assert.equal(isBlockedHost(host), false, host);
  }
});
