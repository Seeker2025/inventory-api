import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { Database } from "../db/client.ts";

export function registerHealthRoute(app: FastifyInstance, db: Database): void {
  app.get("/health", { config: { public: true } }, async (request, reply) => {
    try {
      // Unlike "select 1", this makes SQLite read the database itself.
      db.get(sql`select count(*) from sqlite_master`);
      return { status: "ok" };
    } catch (error) {
      request.log.error(error, "Health check failed: database is unavailable");
      return reply.code(503).send({ status: "error" });
    }
  });
}
