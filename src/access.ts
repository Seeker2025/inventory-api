import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Database } from "./db/client.ts";
import type { Employee } from "./employees.ts";
import { readSessionCookie } from "./session-cookie.ts";
import { findSessionEmployee } from "./sessions.ts";

declare module "fastify" {
  interface FastifyContextConfig {
    /** Makes the route available without authentication. */
    public?: boolean;
  }
  interface FastifyRequest {
    /** The Employee who is logged in. Always `null` on public routes. */
    employee: Employee | null;
  }
}

/**
 * Refuses every request without a valid Session, including ones to unknown URLs, unless its route is
 * marked as public. Public routes never look up a Session, so they work without the database.
 * Malformed URLs never get this far: Fastify rejects them itself, before any hook or handler runs.
 */
export function requireAuthentication(app: FastifyInstance, db: Database): void {
  app.decorateRequest("employee", null);
  app.addHook("onRequest", async (request, reply) => {
    if (request.routeOptions.config?.public === true) return;
    const token = readSessionCookie(request);
    const employee = token && findSessionEmployee(db, token);
    if (!employee) return reply.code(401).send({ error: "Unauthorized" });
    request.employee = employee;
  });
}

/** Returns the logged-in Employee. Only for routes that aren't public. */
export function loggedInEmployee(request: FastifyRequest): Employee {
  if (!request.employee) throw new Error("The route is public, so nobody is logged in");
  return request.employee;
}
