import test from "node:test";
import assert from "node:assert/strict";
import { auth, apiFor, loadCsrf } from "../src/api.js";
import { total, monthExpenses, breakdown } from "../src/finance.js";

test("session writes send CSRF headers, rotate after login, and handle expiry", async t => {
  const calls = [];
  let token = 0;
  let expired = false;
  const events = [];
  globalThis.window = { dispatchEvent: event => events.push(event.type) };
  t.after(() => { delete globalThis.window; });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/csrf")) return Response.json({token: String(++token)});
    if (expired) return Response.json({detail: "Sign in again."}, {status: 401});
    if (url.endsWith("/logout")) return new Response(null, {status: 204});
    return Response.json({id: 1});
  });
  await auth.login({});
  assert.equal(calls.at(-1).options.headers["X-CSRF-TOKEN"], "1");
  await loadCsrf();
  await apiFor("live").createCategory({name: "Coffee"});
  assert.equal(calls.at(-1).options.headers["X-CSRF-TOKEN"], "2");
  assert.equal(calls.at(-1).options.credentials, "same-origin");
  await auth.logout();
  expired = true;
  await assert.rejects(apiFor("live").expenses(), /Sign in again/);
  assert.ok(events.includes("session-expired"));
});

test("dashboard calculations use only the active account's response", async t => {
  let account = 0;
  const data = [12.34, 56.78].map((amount, i) => [
    {amount, categoryId: i + 1, categoryName: "Travel", expenseDate: "2026-01-02"}
  ]);
  t.mock.method(globalThis, "fetch", async () => Response.json(data[account]));
  globalThis.window = new EventTarget();
  t.after(() => { delete globalThis.window; });
  for (const expected of [1234, 5678]) {
    const items = monthExpenses(await apiFor("live").expenses(), "2026-01");
    assert.equal(total(items), expected);
    assert.equal(breakdown(items)[0].cents, expected);
    account++;
  }
});
