import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getAdmin } from "./db.js";

export const ALLOWED_DOMAIN = "evolutagency.com";

export interface AuthedUser {
  id: string;
  email: string;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

function isAllowedEmail(email: string | undefined): boolean {
  return Boolean(email && email.toLowerCase().endsWith("@" + ALLOWED_DOMAIN));
}

// Verifies the Supabase access token from the Authorization header and enforces
// the @evolutagency.com domain. Throws AuthError on failure.
export async function requireUser(req: VercelRequest): Promise<AuthedUser> {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new AuthError("Not signed in.");

  const { data, error } = await getAdmin().auth.getUser(token);
  if (error || !data.user) throw new AuthError("Invalid or expired session.");

  const email = data.user.email;
  if (!isAllowedEmail(email))
    throw new AuthError("Access restricted to @evolutagency.com accounts.", 403);

  return { id: data.user.id, email: email as string };
}

export function requireAdmin(user: AuthedUser): void {
  const list = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!list.includes(user.email.toLowerCase()))
    throw new AuthError("Admin access required.", 403);
}

// Small helper so handlers can turn an AuthError (or any thrown value) into a
// consistent JSON error response.
export function sendError(res: VercelResponse, err: unknown): void {
  if (err instanceof AuthError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : "Unexpected server error.";
  res.status(500).json({ error: message });
}
