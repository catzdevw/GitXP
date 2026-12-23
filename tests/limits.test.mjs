import assert from "node:assert/strict";
import { test } from "node:test";
import { clientKey, RequestLimits } from "../apps/api/dist/limits.js";

test("only the free Render path considers the nearest forwarded address", () => {
  const peer = "192.0.2.1";
  const chain = "192.0.2.8, 192.0.2.9";
  assert.equal(clientKey(peer, chain, false), peer);
  assert.equal(clientKey(peer, chain, true), "192.0.2.9");
  assert.equal(clientKey(peer, "192.0.2.8, invalid", true), peer);
  assert.equal(clientKey(peer, undefined, true), peer);
  assert.equal(clientKey("::ffff:192.0.2.1", undefined, false), peer);
  assert.equal(
    clientKey("2001:db8::a", undefined, false),
    clientKey("2001:0db8:0:0::b", undefined, false),
  );
  assert.notEqual(
    clientKey("2001:db8:1::a", undefined, false),
    clientKey("2001:db8::a", undefined, false),
  );
});

test("route budgets isolate users, health, OAuth, sources, writes and dashboard polling", () => {
  const limits = new RequestLimits();
  for (const [path, method, budget] of [
    ["/api/v1/me/overview", "GET", 240],
    ["/health/ready", "GET", 120],
    ["/api/v1/auth/github/start", "GET", 60],
    ["/api/v1/sources", "GET", 60],
    ["/api/v1/syncs", "POST", 60],
  ]) {
    for (let i = 0; i < budget; i++) assert.equal(limits.retryAfter(path, method, "a", 0), 0);
    assert.equal(limits.retryAfter(path.toUpperCase(), method, "a", 0), 60);
    assert.equal(limits.retryAfter(path, method, "b", 0), 0);
  }
  assert.equal(limits.retryAfter("/api/v1/auth/github/callback", "GET", "a", 59001), 1);
  assert.equal(limits.retryAfter("/api/v1/me/sources", "PUT", "a", 59001), 1);
  assert.equal(limits.retryAfter("/api/v1/me/activity/id/source/", "HEAD", "a", 59001), 1);
  assert.equal(limits.retryAfter("/", "GET", "a", 59001), 0);
  assert.equal(limits.retryAfter("/api/v1/auth/github/start", "GET", "a", 60000), 0);
});

test("overflow remains bounded without resetting active limits", () => {
  const limits = new RequestLimits(1);
  const take = (key, now = 0) => limits.retryAfter("/api/v1/syncs", "POST", key, now);
  for (let i = 0; i < 60; i++) {
    assert.equal(take("existing"), 0);
    assert.equal(take(String(i)), 0);
  }
  assert.equal(take("another"), 60);
  assert.equal(take("existing"), 60);
  assert.equal(take("new", 60000), 0);
});
