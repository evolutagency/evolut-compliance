// GPT Images connector: an MCP server plus the small OAuth server Claude needs
// to log people in. Uses only web standards, so it runs on Supabase (Deno) and
// in the Node tests. Everything that touches the outside world is in Deps.
import { CARD_HTML } from "./card.ts";

export type User = { id: string; email: string };
export type ImageRequest = { prompt: string; size: string; quality: string; model: string };
/** A finished image, with the size it was made in. */
export type SourceImage = { path: string; size: string };
export type GrantKind = "code" | "refresh";
export type Grant = { userId: string; data: Record<string, string> };

export type Config = {
  /** Public address of the function, without a trailing slash. */
  baseUrl: string;
  /** Site that publishes the OAuth metadata and the login page. */
  issuer: string;
  loginOrigin: string;
  /** Where image files are served from, allowed in the card. */
  imageOrigin: string;
  signingKey: string;
};

export type Deps = {
  now(): number;
  allowLoginAttempt(email: string): Promise<boolean>;
  verifyPassword(email: string, password: string): Promise<User | null>;
  /** Returns the user only while the account is active. */
  getUser(id: string): Promise<User | null>;
  saveGrant(hash: string, kind: GrantKind, grant: Grant, expiresAt: number): Promise<void>;
  /** Uses up a grant. Must be atomic, so a grant works only once. */
  takeGrant(hash: string, kind: GrantKind): Promise<Grant | null>;
  reserve(user: User, request: ImageRequest): Promise<{ id: string } | { limit: string }>;
  finish(id: string, outcome: { status: "done" | "failed"; path?: string; tokens?: number }): Promise<void>;
  /** Finds a finished image made by this user. Without an id, the newest one. */
  findImage(userId: string, id?: string): Promise<SourceImage | null>;
  /** Makes a new image, or a changed version of source when it is given. */
  generate(request: ImageRequest, source?: SourceImage): Promise<{ bytes: Uint8Array; tokens?: number }>;
  saveImage(id: string, bytes: Uint8Array): Promise<{ path: string; imageUrl: string; downloadUrl: string }>;
};

/** An error whose message is safe and useful to show to the user. */
export class PublicError extends Error {}

export const CLIENT_ID = "claude";
export const CARD_URI = "ui://gpt-images/card-v1.html";
const ACCESS_SECONDS = 60 * 60;
const REFRESH_SECONDS = 60 * 60 * 24 * 90;
const CODE_SECONDS = 60;
const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];

// All sides are multiples of 16, as the OpenAI image API requires.
export const SIZES: Record<string, string> = {
  square: "1024x1024",
  feed: "1024x1280",
  story: "1008x1792",
  portrait: "1024x1536",
  landscape: "1536x1024",
  banner: "1792x1008",
};
const QUALITIES = ["low", "medium", "high"];
const MODELS: Record<string, string> = { flare: "gpt-image-2.6-flare", sunburst: "gpt-image-2.6-sunburst" };

const TOOL = {
  name: "generate_image",
  title: "Generate image with GPT",
  description:
    "Makes one new image with OpenAI's GPT Image model and shows it to the user in the chat as a card with a download button. Use when the user types /gpt with an image request, or asks for GPT, ChatGPT or OpenAI to make an image. Each call spends the agency's OpenAI credit, so call it once per image requested. To change a picture made here earlier, use edit_image instead.",
  inputSchema: {
    type: "object",
    properties: {
      prompt: {
        type: "string",
        minLength: 1,
        maxLength: 8000,
        description: "What to draw. Keep the user's wording and any on-image text exactly. Do not invent product claims, prices or reviews.",
      },
      shape: {
        type: "string",
        enum: Object.keys(SIZES),
        default: "square",
        description: "square 1:1, feed 4:5 (Instagram post), story 9:16 (story or reel), portrait 2:3, landscape 3:2, banner 16:9",
      },
      quality: { type: "string", enum: QUALITIES, default: "medium", description: "Higher quality costs more and takes longer." },
      model: { type: "string", enum: Object.keys(MODELS), default: "flare", description: "Use flare unless the user asks for sunburst." },
    },
    required: ["prompt"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  _meta: { ui: { resourceUri: CARD_URI } },
};

const EDIT_TOOL = {
  name: "edit_image",
  title: "Edit image with GPT",
  description:
    "Changes a picture that generate_image or edit_image made earlier for this user, and shows the new version in the chat as a card. The original is kept. Use when the user asks to change, add to or remove something from a GPT image, such as 'put a crown on its head'. It cannot open photos attached to the chat or pictures made elsewhere. Each call spends the agency's OpenAI credit.",
  inputSchema: {
    type: "object",
    properties: {
      prompt: {
        type: "string",
        minLength: 1,
        maxLength: 8000,
        description: "The change to make, in the user's words, plus what must stay the same. Do not invent product claims, prices or reviews.",
      },
      image_id: {
        type: "string",
        description: "The image ID from the earlier result in this chat. Always pass it when you have it. Without it, the user's newest image is changed.",
      },
      shape: { ...TOOL.inputSchema.properties.shape, default: undefined, description: "Leave out to keep the original shape." },
      quality: TOOL.inputSchema.properties.quality,
      model: TOOL.inputSchema.properties.model,
    },
    required: ["prompt"],
    additionalProperties: false,
  },
  annotations: TOOL.annotations,
  _meta: TOOL._meta,
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// ---------- helpers ----------

const encoder = new TextEncoder();

function base64url(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64url(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}

export async function sha256(text: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(text))));
}

const randomToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

const hmacKey = (secret: string) =>
  crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

async function signToken(payload: Record<string, unknown>, secret: string): Promise<string> {
  const body = base64url(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(body));
  return `${body}.${base64url(new Uint8Array(signature))}`;
}

async function readToken(token: string, secret: string): Promise<Record<string, unknown> | null> {
  try {
    const [body, signature, extra] = token.split(".");
    if (!body || !signature || extra !== undefined) return null;
    const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret), fromBase64url(signature), encoder.encode(body));
    return valid ? JSON.parse(new TextDecoder().decode(fromBase64url(body))) : null;
  } catch {
    return null;
  }
}

/** Only Claude may receive logins: the hosted apps, or Claude Code on the user's own computer. */
export function isAllowedRedirect(uri: string): boolean {
  if (uri === "https://claude.ai/api/mcp/auth_callback" || uri === "https://claude.com/api/mcp/auth_callback") return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?\/callback$/.test(uri);
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });
}

// ---------- server ----------

export function createHandler(config: Config, deps: Deps): (request: Request) => Promise<Response> {
  const mcpUrl = `${config.baseUrl}/mcp`;
  const seconds = () => Math.floor(deps.now() / 1000);

  const unauthorized = () =>
    json({ error: "invalid_token" }, 401, {
      "WWW-Authenticate": `Bearer resource_metadata="${config.baseUrl}/resource-metadata"`,
      "Access-Control-Expose-Headers": "WWW-Authenticate",
    });

  async function issueTokens(user: User): Promise<Response> {
    const refresh = randomToken();
    await deps.saveGrant(await sha256(refresh), "refresh", { userId: user.id, data: {} }, deps.now() + REFRESH_SECONDS * 1000);
    const access = await signToken({ sub: user.id, aud: mcpUrl, exp: seconds() + ACCESS_SECONDS }, config.signingKey);
    return json({ access_token: access, token_type: "Bearer", expires_in: ACCESS_SECONDS, refresh_token: refresh, scope: "images" });
  }

  async function register(request: Request): Promise<Response> {
    const body = await request.json().catch(() => null);
    const uris: unknown = body?.redirect_uris;
    if (!Array.isArray(uris) || uris.length === 0 || !uris.every((uri) => typeof uri === "string" && isAllowedRedirect(uri))) {
      return json({ error: "invalid_redirect_uri", error_description: "This connector only works with Claude." }, 400);
    }
    return json(
      {
        client_id: CLIENT_ID,
        client_name: "Claude",
        redirect_uris: uris,
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      },
      201,
    );
  }

  async function login(request: Request): Promise<Response> {
    const cors = { "Access-Control-Allow-Origin": config.loginOrigin, Vary: "Origin" };
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: { ...cors, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type" },
      });
    }
    const fail = (message: string, status = 400) => json({ error: message }, status, cors);
    if (request.method !== "POST") return fail("Not allowed.", 405);
    if (request.headers.get("Origin") !== config.loginOrigin) return fail("Not allowed.", 403);

    const body = await request.json().catch(() => null);
    const text = (key: string) => (typeof body?.[key] === "string" ? (body[key] as string) : "");
    const redirectUri = text("redirect_uri");
    const challenge = text("code_challenge");
    const resource = text("resource");
    if (
      text("client_id") !== CLIENT_ID ||
      text("response_type") !== "code" ||
      !isAllowedRedirect(redirectUri) ||
      text("code_challenge_method") !== "S256" ||
      !/^[A-Za-z0-9_-]{43}$/.test(challenge) ||
      (resource && resource !== mcpUrl)
    ) {
      return fail("This login link is not valid. Start again from Claude.");
    }
    const email = text("email").trim().toLowerCase();
    const password = text("password");
    if (!email || !password) return fail("Enter your email and password.");
    if (!(await deps.allowLoginAttempt(email))) return fail("Too many attempts. Wait 15 minutes and try again.", 429);
    const user = await deps.verifyPassword(email, password);
    if (!user) return fail("The email or password is wrong.", 401);

    const code = randomToken();
    const grant = { userId: user.id, data: { redirect_uri: redirectUri, code_challenge: challenge } };
    await deps.saveGrant(await sha256(code), "code", grant, deps.now() + CODE_SECONDS * 1000);
    const target = new URL(redirectUri);
    target.searchParams.set("code", code);
    target.searchParams.set("iss", config.issuer);
    if (text("state")) target.searchParams.set("state", text("state"));
    return json({ redirect: target.href }, 200, cors);
  }

  async function token(request: Request): Promise<Response> {
    const form = new URLSearchParams(await request.text());
    const get = (key: string) => form.get(key) ?? "";
    const refuse = (error: string) => json({ error }, 400);
    if (get("client_id") && get("client_id") !== CLIENT_ID) return json({ error: "invalid_client" }, 401);
    if (get("resource") && get("resource") !== mcpUrl) return refuse("invalid_target");

    if (get("grant_type") === "authorization_code") {
      if (!get("code") || !get("code_verifier")) return refuse("invalid_request");
      const grant = await deps.takeGrant(await sha256(get("code")), "code");
      const matches =
        grant &&
        grant.data.redirect_uri === get("redirect_uri") &&
        grant.data.code_challenge === (await sha256(get("code_verifier")));
      const user = matches ? await deps.getUser(grant.userId) : null;
      return user ? issueTokens(user) : refuse("invalid_grant");
    }
    if (get("grant_type") === "refresh_token") {
      if (!get("refresh_token")) return refuse("invalid_request");
      const grant = await deps.takeGrant(await sha256(get("refresh_token")), "refresh");
      const user = grant ? await deps.getUser(grant.userId) : null;
      return user ? issueTokens(user) : refuse("invalid_grant");
    }
    return refuse("unsupported_grant_type");
  }

  async function makeImage(args: Record<string, unknown>, user: User, editing: boolean) {
    const problem = (text: string) => ({ content: [{ type: "text", text }], isError: true });
    const prompt = typeof args.prompt === "string" ? args.prompt.trim() : "";
    const pick = (options: Record<string, string>, key: string) => (Object.hasOwn(options, key) ? options[key] : undefined);
    const keepShape = editing && args.shape === undefined;
    const chosenSize = pick(SIZES, String(args.shape ?? "square"));
    const quality = String(args.quality ?? "medium");
    const model = pick(MODELS, String(args.model ?? "flare"));
    if (!prompt || prompt.length > 8000) return problem("The prompt must be between 1 and 8000 characters.");
    if (!chosenSize || !model || !QUALITIES.includes(quality)) return problem("That shape, quality or model is not supported.");

    let source: SourceImage | undefined;
    if (editing) {
      const id = args.image_id;
      if (id !== undefined && (typeof id !== "string" || !UUID.test(id))) return problem("That image ID is not valid.");
      source = (await deps.findImage(user.id, id)) ?? undefined;
      if (!source) return problem("That image was not found. Only pictures this user made with GPT Images can be changed.");
    }
    const size = keepShape && source ? source.size : chosenSize;
    const request: ImageRequest = { prompt, size, quality, model };
    const reservation = await deps.reserve(user, request);
    if ("limit" in reservation) return problem(reservation.limit);
    try {
      const { bytes, tokens } = await deps.generate(request, source);
      const saved = await deps.saveImage(reservation.id, bytes);
      await deps.finish(reservation.id, { status: "done", path: saved.path, tokens });
      return {
        content: [
          {
            type: "text",
            text: `GPT ${editing ? "changed" : "made"} the image and the user can see it in the card above. Image ID ${reservation.id} (pass it to edit_image to change this picture). Model ${model}, ${size}, ${quality} quality. You have not seen the picture, so do not describe details of it. If the user says no card appeared, give them this link: ${saved.imageUrl}`,
          },
        ],
        structuredContent: { imageId: reservation.id, imageUrl: saved.imageUrl, downloadUrl: saved.downloadUrl, prompt, model, size, quality },
      };
    } catch (error) {
      await deps.finish(reservation.id, { status: "failed" }).catch(() => {});
      if (error instanceof PublicError) return problem(error.message);
      console.error("image failed", error instanceof Error ? error.message : "unknown error");
      return problem("The image could not be made. Try again in a minute.");
    }
  }

  async function mcp(request: Request): Promise<Response> {
    const bearer = /^Bearer (.+)$/i.exec(request.headers.get("Authorization") ?? "")?.[1];
    const claims = bearer ? await readToken(bearer, config.signingKey) : null;
    if (!claims || claims.aud !== mcpUrl || typeof claims.sub !== "string" || Number(claims.exp) <= seconds()) return unauthorized();
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { Allow: "POST" });

    const message = await request.json().catch(() => null);
    const rpcError = (id: unknown, code: number, text: string) => json({ jsonrpc: "2.0", id: id ?? null, error: { code, message: text } });
    if (!message || typeof message !== "object" || Array.isArray(message) || typeof message.method !== "string") {
      return rpcError(null, -32600, "Invalid request");
    }
    if (message.id === undefined) return new Response(null, { status: 202 });
    const reply = (result: unknown) => json({ jsonrpc: "2.0", id: message.id, result });
    const params = message.params ?? {};

    switch (message.method) {
      case "initialize":
        return reply({
          protocolVersion: PROTOCOL_VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOL_VERSIONS[0],
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: "gpt-images", title: "GPT Images", version: "1.1.0" },
        });
      case "ping":
        return reply({});
      case "tools/list":
        return reply({ tools: [TOOL, EDIT_TOOL] });
      case "resources/list":
        return reply({ resources: [{ uri: CARD_URI, name: "GPT image card", mimeType: "text/html;profile=mcp-app" }] });
      case "resources/read":
        if (params.uri !== CARD_URI) return rpcError(message.id, -32002, "Resource not found");
        return reply({
          contents: [
            {
              uri: CARD_URI,
              mimeType: "text/html;profile=mcp-app",
              text: CARD_HTML,
              _meta: { ui: { csp: { resourceDomains: [config.imageOrigin] }, prefersBorder: true } },
            },
          ],
        });
      case "tools/call": {
        if (params.name !== TOOL.name && params.name !== EDIT_TOOL.name) return rpcError(message.id, -32602, "Unknown tool");
        // Checked on every image, so removing a login stops access at once.
        const user = await deps.getUser(claims.sub);
        if (!user) return unauthorized();
        return reply(await makeImage(params.arguments ?? {}, user, params.name === EDIT_TOOL.name));
      }
      default:
        return rpcError(message.id, -32601, "Method not found");
    }
  }

  return async (request) => {
    const path = new URL(request.url).pathname.replace(/^.*\/gpt-images(?=\/|$)/, "").replace(/\/$/, "");
    try {
      if (path === "/mcp") return await mcp(request);
      if (path === "/login") return await login(request);
      if (path === "/register" && request.method === "POST") return await register(request);
      if (path === "/token" && request.method === "POST") return await token(request);
      if (path === "/resource-metadata" && request.method === "GET") {
        return json({
          resource: mcpUrl,
          resource_name: "GPT Images",
          authorization_servers: [config.issuer],
          scopes_supported: ["images"],
          bearer_methods_supported: ["header"],
        });
      }
      return json({ error: "not_found" }, 404);
    } catch (error) {
      console.error("request failed", path, error instanceof Error ? error.message : "unknown error");
      return json({ error: "server_error" }, 500);
    }
  };
}
