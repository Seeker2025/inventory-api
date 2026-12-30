import type { FastifyInstance } from "fastify";
import type { Database } from "../db/client.ts";
import { clearSessionCookie, readSessionCookie } from "../session-cookie.ts";
import { deleteSession } from "../sessions.ts";

export interface LogoutOptions {
  cookieSecure: boolean;
}

export function registerLogoutRoute(
  app: FastifyInstance,
  db: Database,
  { cookieSecure }: LogoutOptions,
): void {
  app.post("/logout", async (request, reply) => {
    const token = readSessionCookie(request);
    if (token) deleteSession(db, token);
    clearSessionCookie(reply, { secure: cookieSecure });
    return reply.code(204).send();
  });
}
