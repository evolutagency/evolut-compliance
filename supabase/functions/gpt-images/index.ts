// Supabase entry point: connects core.ts to the database, storage and OpenAI.
// Deploy with verify_jwt off. This function does its own login checks.
import { createClient } from "npm:@supabase/supabase-js@2.45.0";
import { createHandler, PublicError, type Deps, type User } from "./core.ts";

const env = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

const SUPABASE_URL = env("SUPABASE_URL");
const SERVICE_KEY = env("SUPABASE_SERVICE_ROLE_KEY");
const SITE = "https://compliance.evolutagency.com";
const STAFF_DOMAIN = "@evolutagency.com";
const BUCKET = "gpt-images";
const USER_DAILY_LIMIT = 30;
const TEAM_DAILY_LIMIT = 100;

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const db = createClient(SUPABASE_URL, SERVICE_KEY, options);

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

// A separate key for login tokens, so they can never double as another secret.
async function deriveSigningKey(): Promise<string> {
  const data = new TextEncoder().encode(`gpt-images login tokens v1:${SERVICE_KEY}`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const deps: Deps = {
  now: () => Date.now(),

  async allowLoginAttempt(email) {
    return must(await db.rpc("gpt_images_allow_login", { p_email: email })) === true;
  },

  async verifyPassword(email, password) {
    if (!email.endsWith(STAFF_DOMAIN)) return null;
    // A fresh client per login, so one person's session never reaches another.
    const auth = createClient(SUPABASE_URL, env("SUPABASE_ANON_KEY"), options);
    const { data, error } = await auth.auth.signInWithPassword({ email, password });
    if (error || !data.user) return null;
    await auth.auth.signOut({ scope: "local" });
    return deps.getUser(data.user.id);
  },

  async getUser(id): Promise<User | null> {
    const { data, error } = await db.auth.admin.getUserById(id);
    if (error) {
      if (error.status === 404) return null;
      throw new Error(error.message);
    }
    const user = data.user;
    const email = user?.email?.toLowerCase() ?? "";
    const banned = (user as { banned_until?: string } | null)?.banned_until;
    if (!user || !email.endsWith(STAFF_DOMAIN) || !user.email_confirmed_at) return null;
    if (banned && Date.parse(banned) > Date.now()) return null;
    return { id: user.id, email };
  },

  async saveGrant(hash, kind, grant, expiresAt) {
    must(
      await db.from("gpt_images_grants").insert({
        hash,
        kind,
        user_id: grant.userId,
        data: grant.data,
        expires_at: new Date(expiresAt).toISOString(),
      }),
    );
  },

  async takeGrant(hash, kind) {
    const rows = must(
      await db
        .from("gpt_images_grants")
        .delete()
        .eq("hash", hash)
        .eq("kind", kind)
        .gt("expires_at", new Date().toISOString())
        .select("user_id, data"),
    ) as { user_id: string; data: Record<string, string> }[] | null;
    return rows?.length ? { userId: rows[0].user_id, data: rows[0].data } : null;
  },

  async reserve(user, request) {
    const result = must(
      await db.rpc("gpt_images_reserve", {
        p_user: user.id,
        p_prompt: request.prompt,
        p_model: request.model,
        p_size: request.size,
        p_quality: request.quality,
        p_user_limit: USER_DAILY_LIMIT,
        p_team_limit: TEAM_DAILY_LIMIT,
      }),
    ) as { id?: string; limit?: "user" | "team" };
    if (result.id) return { id: result.id };
    return {
      limit:
        result.limit === "user"
          ? `You have reached today's limit of ${USER_DAILY_LIMIT} GPT images. It resets at midnight UTC.`
          : `The team has reached today's limit of ${TEAM_DAILY_LIMIT} GPT images. It resets at midnight UTC.`,
    };
  },

  async finish(id, outcome) {
    must(
      await db
        .from("gpt_images_log")
        .update({ status: outcome.status, path: outcome.path ?? null, tokens: outcome.tokens ?? null })
        .eq("id", id),
    );
  },

  async findImage(userId, id) {
    let query = db.from("gpt_images_log").select("path, size").eq("user_id", userId).eq("status", "done").not("path", "is", null);
    if (id) query = query.eq("id", id);
    const rows = must(await query.order("created_at", { ascending: false }).limit(1)) as { path: string; size: string }[] | null;
    return rows?.[0] ?? null;
  },

  async generate(request, source) {
    const key = Deno.env.get("OPENAI_API_KEY");
    if (!key) throw new PublicError("The OpenAI key has not been added to Supabase yet.");
    const fields = { ...request, n: 1, output_format: "jpeg", output_compression: 92 };
    const headers: Record<string, string> = { Authorization: `Bearer ${key.trim()}` };
    let body: BodyInit;
    if (source) {
      const original = must(await db.storage.from(BUCKET).download(source.path));
      if (!original) throw new Error("The original image is missing");
      const form = new FormData();
      for (const [name, value] of Object.entries(fields)) form.append(name, String(value));
      form.append("image[]", new Blob([original], { type: "image/jpeg" }), "image.jpg");
      body = form; // fetch sets the multipart content type itself
    } else {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(fields);
    }
    let response: Response;
    try {
      response = await fetch(`https://api.openai.com/v1/images/${source ? "edits" : "generations"}`, {
        method: "POST",
        headers,
        body,
        // Supabase ends a silent request at 150 seconds, so stop before that.
        signal: AbortSignal.timeout(130_000),
      });
    } catch {
      throw new PublicError("OpenAI took too long. Try again, or use a lower quality.");
    }
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const message = String(result?.error?.message ?? "").slice(0, 300);
      console.error("openai error", response.status, result?.error?.code ?? "");
      if (response.status === 401) throw new PublicError("OpenAI did not accept the API key. Check the key in Supabase.");
      if (response.status === 429) throw new PublicError("OpenAI says the account is out of credit or too busy right now.");
      if (response.status === 400) throw new PublicError(`OpenAI refused this request: ${message}`);
      throw new PublicError("OpenAI had a problem. Try again in a minute.");
    }
    const encoded = result?.data?.[0]?.b64_json;
    if (typeof encoded !== "string") throw new Error("OpenAI returned no image");
    return { bytes: Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)), tokens: result.usage?.total_tokens };
  },

  async saveImage(id, bytes) {
    const path = `${new Date().toISOString().slice(0, 7)}/${id}.jpg`;
    must(await db.storage.from(BUCKET).upload(path, bytes, { contentType: "image/jpeg", cacheControl: "31536000" }));
    const year = 60 * 60 * 24 * 365;
    const signed = must(await db.storage.from(BUCKET).createSignedUrl(path, year));
    if (!signed) throw new Error("No image link was created");
    const download = new URL(signed.signedUrl);
    download.searchParams.set("download", `gpt-image-${id.slice(0, 8)}.jpg`);
    return { path, imageUrl: signed.signedUrl, downloadUrl: download.href };
  },
};

const handler = createHandler(
  {
    baseUrl: `${SUPABASE_URL}/functions/v1/gpt-images`,
    issuer: `${SITE}/gpt-images`,
    loginOrigin: SITE,
    imageOrigin: SUPABASE_URL,
    signingKey: await deriveSigningKey(),
  },
  deps,
);

Deno.serve(handler);
