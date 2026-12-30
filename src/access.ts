import type { FastifyInstance } from "fastify";

declare module "fastify" {
  interface FastifyContextConfig {
    /** Makes the route available without authentication. */
    public?: boolean;
  }
}

/**
 * Refuses every request, including ones to unknown URLs, unless its route is marked as public.
 * Malformed URLs never get this far: Fastify rejects them itself, before any hook or handler runs.
 */
export function requireAuthentication(app: FastifyInstance): void {
  app.addHook("onRequest", async (request, reply) => {
    if (request.routeOptions.config?.public === true) return;
    return reply.code(401).send({ error: "Unauthorized" });
  });
}
