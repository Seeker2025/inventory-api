import type { FastifyInstance } from "fastify";
import type { Database } from "../db/client.ts";
import { verifyCredentials } from "../employees.ts";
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
  app.post("/login", { config: { public: true } }, async (request, reply) => {
    const credentials = parseCredentials(request.body);
    if (!credentials) return reply.code(400).send({ error: "Bad Request" });
    const employee = await verifyCredentials(db, credentials.username, credentials.password);
    if (!employee) return reply.code(401).send({ error: "Unauthorized" });
    const token = createSession(db, employee.id, readSessionCookie(request));
    setSessionCookie(reply, token, { secure: cookieSecure });
    return employee;
  });
}

/** Checked by hand because Fastify's schema validation would turn numbers and `null` into strings. */
function parseCredentials(body: unknown): { username: string; password: string } | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const { username, password } = body as Record<string, unknown>;
  if (typeof username !== "string" || typeof password !== "string") return undefined;
  return { username, password };
}
