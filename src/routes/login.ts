import type { FastifyInstance } from "fastify";
import type { Database } from "../db/client.ts";
import { verifyCredentials } from "../employees.ts";
import { LoginAttempts } from "../login-attempts.ts";
import { readSessionCookie, setSessionCookie } from "../session-cookie.ts";
import { createSession } from "../sessions.ts";

export interface LoginOptions {
  cookieSecure: boolean;
}

export function registerLoginRoute(
  app: FastifyInstance,
  db: Database,
  { cookieSecure }: LoginOptions,
): void {
  const attempts = new LoginAttempts();
  app.post("/login", { config: { public: true } }, async (request, reply) => {
    const credentials = parseCredentials(request.body);
    if (!credentials) return reply.code(400).send({ error: "Bad Request" });
    const { username, password } = credentials;
    const retryAfter = attempts.tryAttempt(username, request.ip);
    if (retryAfter !== undefined) {
      return reply.code(429).header("retry-after", retryAfter).send({ error: "Too Many Requests" });
    }
    const verified = await verifyCredentials(db, username, password);
    const token = verified && createSession(db, verified, readSessionCookie(request));
    if (!token) return reply.code(401).send({ error: "Unauthorized" });
    attempts.reset(username, request.ip);
    setSessionCookie(reply, token, { secure: cookieSecure });
    return verified.employee;
  });
}

/** Checked by hand because Fastify's schema validation would turn numbers and `null` into strings. */
function parseCredentials(body: unknown): { username: string; password: string } | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const { username, password } = body as Record<string, unknown>;
  if (typeof username !== "string" || typeof password !== "string") return undefined;
  return { username, password };
}
