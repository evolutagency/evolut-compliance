import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHandler, isAllowedRedirect, PublicError, sha256, SIZES, type Deps, type Grant, type SourceImage } from "../supabase/functions/gpt-images/core.ts";

const BASE = "https://project.supabase.co/functions/v1/gpt-images";
const SITE = "https://compliance.evolutagency.com";
const CALLBACK = "https://claude.ai/api/mcp/auth_callback";
const VERIFIER = "v".repeat(64);
const IMAGE_ID = "0b8f5c1e-1111-4222-8333-444455556666";
const USER = { id: "user-1", email: "person@evolutagency.com" };

function setup(overrides: Partial<Deps> = {}) {
  const state = { now: 1_800_000_000_000, active: true, generated: 0, finished: [] as string[], sources: [] as (SourceImage | undefined)[], requests: [] as string[] };
  const grants = new Map<string, Grant & { expiresAt: number }>();
  const deps: Deps = {
    now: () => state.now,
    allowLoginAttempt: async () => true,
    verifyPassword: async (email, password) => (email === USER.email && password === "right" ? USER : null),
    getUser: async (id) => (state.active && id === USER.id ? USER : null),
    saveGrant: async (hash, kind, grant, expiresAt) => void grants.set(kind + hash, { ...grant, expiresAt }),
    takeGrant: async (hash, kind) => {
      const grant = grants.get(kind + hash);
      grants.delete(kind + hash);
      return grant && grant.expiresAt > state.now ? grant : null;
    },
    reserve: async () => ({ id: "image-1" }),
    finish: async (_id, outcome) => void state.finished.push(outcome.status),
    findImage: async (userId, id) =>
      userId === USER.id && (!id || id === IMAGE_ID) ? { path: "2026-12/original.jpg", size: SIZES.story } : null,
    generate: async (request, source) => {
      state.sources.push(source);
      state.requests.push(request.size);
      state.generated++; return { bytes: new Uint8Array([255, 216]) };
    },
    saveImage: async () => ({ path: "p", imageUrl: "https://project.supabase.co/i.jpg", downloadUrl: "https://project.supabase.co/i.jpg?download=1" }),
    ...overrides,
  };
  const config = { baseUrl: BASE, issuer: `${SITE}/gpt-images`, loginOrigin: SITE, imageOrigin: "https://project.supabase.co", signingKey: "test-signing-key" };
  // Supabase passes the path without the /functions/v1 prefix.
  const handler = createHandler(config, deps);
  const send = (path: string, init?: RequestInit) => handler(new Request(`http://edge/gpt-images${path}`, init));
  return { state, send };
}
type Send = ReturnType<typeof setup>["send"];

async function login(send: Send, changes: Record<string, string> = {}, origin = SITE) {
  return send("/login", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({
      email: USER.email, password: "right", client_id: "claude", response_type: "code", redirect_uri: CALLBACK,
      code_challenge: await sha256(VERIFIER), code_challenge_method: "S256", state: "abc", resource: `${BASE}/mcp`, ...changes,
    }),
  });
}
const token = (send: Send, fields: Record<string, string>) =>
  send("/token", { method: "POST", body: new URLSearchParams({ client_id: "claude", ...fields }) });

async function connect(send: Send) {
  const { redirect } = await (await login(send)).json();
  const url = new URL(redirect);
  assert.equal(url.searchParams.get("state"), "abc");
  const code = url.searchParams.get("code")!;
  const response = await token(send, { grant_type: "authorization_code", code, code_verifier: VERIFIER, redirect_uri: CALLBACK });
  assert.equal(response.status, 200);
  return { code, tokens: await response.json() };
}
const rpc = (send: Send, access: string, method: string, params: unknown = {}) =>
  send("/mcp", { method: "POST", headers: { Authorization: `Bearer ${access}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
const draw = async (send: Send, access: string, args: unknown = { prompt: "a duck" }) =>
  (await (await rpc(send, access, "tools/call", { name: "generate_image", arguments: args })).json()).result;

test("without a login, Claude is pointed to the login metadata", async () => {
  const { send } = setup();
  for (const headers of [undefined, { Authorization: "Bearer nonsense" }, { Authorization: "Bearer a.b" }]) {
    const response = await send("/mcp", { method: "POST", headers, body: "{}" });
    assert.equal(response.status, 401);
    assert.match(response.headers.get("WWW-Authenticate")!, /resource_metadata="https:\/\/project\.supabase\.co\/functions\/v1\/gpt-images\/resource-metadata"/);
  }
  const metadata = await (await send("/resource-metadata")).json();
  assert.equal(metadata.resource, `${BASE}/mcp`);
});

test("only Claude addresses can receive a login", () => {
  for (const good of [CALLBACK, "http://localhost:3118/callback", "http://127.0.0.1/callback"]) assert.ok(isAllowedRedirect(good), good);
  for (const bad of ["https://evil.com/api/mcp/auth_callback", "https://claude.ai.evil.com/api/mcp/auth_callback", "https://claude.ai/other", "http://localhost:1@evil.com/callback", "http://localhost:80/callback?x=1", "javascript:alert(1)"]) {
    assert.ok(!isAllowedRedirect(bad), bad);
  }
});

test("registration accepts Claude and refuses others", async () => {
  const { send } = setup();
  const register = (redirect_uris: string[]) => send("/register", { method: "POST", body: JSON.stringify({ redirect_uris }) });
  assert.equal((await register([CALLBACK])).status, 201);
  assert.equal((await register([CALLBACK, "https://evil.com/cb"])).status, 400);
  assert.equal((await register([])).status, 400);
});

test("login refuses wrong passwords, changed links and other websites", async () => {
  const { send } = setup();
  assert.equal((await login(send, { password: "wrong" })).status, 401);
  assert.equal((await login(send, { redirect_uri: "https://evil.com/cb" })).status, 400);
  assert.equal((await login(send, { code_challenge_method: "plain" })).status, 400);
  assert.equal((await login(send, { resource: "https://other.example/mcp" })).status, 400);
  assert.equal((await login(send, {}, "https://evil.com")).status, 403);
  const blocked = setup({ allowLoginAttempt: async () => false });
  assert.equal((await login(blocked.send)).status, 429);
});

test("a login code works once, needs the right verifier and expires", async () => {
  const { send, state } = setup();
  const { code } = await connect(send);
  const again = await token(send, { grant_type: "authorization_code", code, code_verifier: VERIFIER, redirect_uri: CALLBACK });
  assert.deepEqual(await again.json(), { error: "invalid_grant" });

  const fresh = async () => new URL((await (await login(send)).json()).redirect).searchParams.get("code")!;
  assert.equal((await token(send, { grant_type: "authorization_code", code: await fresh(), code_verifier: "x".repeat(64), redirect_uri: CALLBACK })).status, 400);
  const late = await fresh();
  state.now += 61_000;
  assert.equal((await token(send, { grant_type: "authorization_code", code: late, code_verifier: VERIFIER, redirect_uri: CALLBACK })).status, 400);
});

test("access expires after an hour and refresh tokens work once", async () => {
  const { send, state } = setup();
  const { tokens } = await connect(send);
  assert.equal((await rpc(send, tokens.access_token, "ping")).status, 200);
  state.now += 3_601_000;
  assert.equal((await rpc(send, tokens.access_token, "ping")).status, 401);
  const renewed = await token(send, { grant_type: "refresh_token", refresh_token: tokens.refresh_token });
  assert.equal(renewed.status, 200);
  assert.equal((await rpc(send, (await renewed.json()).access_token, "ping")).status, 200);
  assert.deepEqual(await (await token(send, { grant_type: "refresh_token", refresh_token: tokens.refresh_token })).json(), { error: "invalid_grant" });
});

test("a removed team member loses access at once", async () => {
  const { send, state } = setup();
  const { tokens } = await connect(send);
  state.active = false;
  assert.equal((await rpc(send, tokens.access_token, "tools/call", { name: "generate_image", arguments: { prompt: "a duck" } })).status, 401);
  assert.equal((await token(send, { grant_type: "refresh_token", refresh_token: tokens.refresh_token })).status, 400);
  assert.equal(state.generated, 0);
});

test("the tool is linked to the card and the card may load the image", async () => {
  const { send } = setup();
  const { tokens } = await connect(send);
  const { result: list } = await (await rpc(send, tokens.access_token, "tools/list")).json();
  const uri = list.tools[0]._meta.ui.resourceUri;
  const { result } = await (await rpc(send, tokens.access_token, "resources/read", { uri })).json();
  assert.equal(result.contents[0].mimeType, "text/html;profile=mcp-app");
  assert.deepEqual(result.contents[0]._meta.ui.csp.resourceDomains, ["https://project.supabase.co"]);
});

test("makes an image and returns links, not image data", async () => {
  const { send, state } = setup();
  const { tokens } = await connect(send);
  const result = await draw(send, tokens.access_token, { prompt: "a duck", shape: "story" });
  assert.equal(result.structuredContent.imageUrl, "https://project.supabase.co/i.jpg");
  assert.equal(result.structuredContent.size, SIZES.story);
  assert.deepEqual(state.finished, ["done"]);
});

const edit = async (send: Send, access: string, args: unknown) =>
  (await (await rpc(send, access, "tools/call", { name: "edit_image", arguments: args })).json()).result;

test("edits use the original picture and keep its shape", async () => {
  const { send, state } = setup();
  const { tokens } = await connect(send);
  const made = await draw(send, tokens.access_token);
  assert.equal(state.sources[0], undefined);
  assert.ok(made.content[0].text.includes(made.structuredContent.imageId));

  const newest = await edit(send, tokens.access_token, { prompt: "add a crown" });
  assert.equal(newest.structuredContent.size, SIZES.story);
  assert.equal(state.sources[1]?.path, "2026-12/original.jpg");
  await edit(send, tokens.access_token, { prompt: "add a crown", image_id: IMAGE_ID, shape: "square" });
  assert.equal(state.requests[2], SIZES.square);
  assert.deepEqual(state.finished, ["done", "done", "done"]);
});

test("edits refuse unknown pictures and bad input without using the limit", async () => {
  let reserved = 0;
  const { send, state } = setup({ reserve: async () => { reserved++; return { id: "x" }; } });
  const { tokens } = await connect(send);
  const other = "0b8f5c1e-1111-4222-8333-444455559999";
  for (const args of [{ prompt: "x", image_id: other }, { prompt: "x", image_id: "../secret" }, { prompt: "x", image_id: 5 }, { prompt: "" }, { prompt: "x", shape: "toString" }]) {
    assert.equal((await edit(send, tokens.access_token, args)).isError, true, JSON.stringify(args));
  }
  assert.equal(reserved, 0);
  assert.equal(state.generated, 0);
});

test("edits count towards the daily limit", async () => {
  const { send, state } = setup({ reserve: async () => ({ limit: "Limit reached" }) });
  const { tokens } = await connect(send);
  assert.equal((await edit(send, tokens.access_token, { prompt: "x" })).content[0].text, "Limit reached");
  assert.equal(state.generated, 0);
});

test("limits and bad input never reach OpenAI", async () => {
  const limited = setup({ reserve: async () => ({ limit: "Limit reached" }) });
  const { tokens } = await connect(limited.send);
  const result = await draw(limited.send, tokens.access_token);
  assert.equal(result.isError, true);
  assert.equal(result.content[0].text, "Limit reached");
  assert.equal(limited.state.generated, 0);

  const open = setup();
  const second = await connect(open.send);
  for (const args of [{}, { prompt: " " }, { prompt: "x", shape: "toString" }, { prompt: "x", quality: "max" }, { prompt: "x", model: "other" }]) {
    assert.equal((await draw(open.send, second.tokens.access_token, args)).isError, true, JSON.stringify(args));
  }
  assert.equal(open.state.generated, 0);
});

test("failed images are released and internal errors stay private", async () => {
  const secret = setup({ generate: async () => { throw new Error("secret detail"); } });
  const first = await connect(secret.send);
  const hidden = await draw(secret.send, first.tokens.access_token);
  assert.ok(!hidden.content[0].text.includes("secret"));
  assert.deepEqual(secret.state.finished, ["failed"]);
  const open = setup({ generate: async () => { throw new PublicError("OpenAI refused this request"); } });
  const second = await connect(open.send);
  assert.equal((await draw(open.send, second.tokens.access_token)).content[0].text, "OpenAI refused this request");
});

test("image sizes are valid for OpenAI", () => {
  for (const size of Object.values(SIZES)) for (const side of size.split("x")) assert.equal(Number(side) % 16, 0, size);
});

test("published login metadata matches the server", () => {
  const metadata = JSON.parse(readFileSync(new URL("../public/.well-known/oauth-authorization-server/gpt-images", import.meta.url), "utf8"));
  const index = readFileSync(new URL("../supabase/functions/gpt-images/index.ts", import.meta.url), "utf8");
  assert.equal(metadata.issuer, `${SITE}/gpt-images`);
  assert.ok(index.includes(`"${SITE}"`));
  assert.ok(metadata.token_endpoint.endsWith("/functions/v1/gpt-images/token"));
});
