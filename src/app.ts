import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import type { Database } from "./db/client.ts";
import { registerHealthRoute } from "./routes/health.ts";

export function buildApp(db: Database, options: FastifyServerOptions = {}): FastifyInstance {
  const app = Fastify(options);
  registerHealthRoute(app, db);
  return app;
}
