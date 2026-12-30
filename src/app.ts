import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import { requireAuthentication } from "./access.ts";
import type { Database } from "./db/client.ts";
import { registerHealthRoute } from "./routes/health.ts";
import { registerLoginRoute } from "./routes/login.ts";
import { registerLogoutRoute } from "./routes/logout.ts";
import { registerMeRoute } from "./routes/me.ts";

export interface AppOptions extends FastifyServerOptions {
  /** Whether browsers send the Session cookie over HTTPS only. On by default. */
  cookieSecure?: boolean;
}

export function buildApp(
  db: Database,
  { cookieSecure = true, ...fastifyOptions }: AppOptions = {},
): FastifyInstance {
  const app = Fastify(fastifyOptions);
  requireAuthentication(app, db);
  registerHealthRoute(app, db);
  registerLoginRoute(app, db, { cookieSecure });
  registerLogoutRoute(app, db, { cookieSecure });
  registerMeRoute(app);
  return app;
}
