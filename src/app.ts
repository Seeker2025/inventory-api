import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import { requireAuthentication } from "./access.ts";
import type { Database } from "./db/client.ts";
import { registerHealthRoute } from "./routes/health.ts";

export function buildApp(db: Database, options: FastifyServerOptions = {}): FastifyInstance {
  const app = Fastify(options);
  requireAuthentication(app);
  registerHealthRoute(app, db);
  return app;
}
