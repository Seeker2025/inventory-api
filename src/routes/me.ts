import type { FastifyInstance } from "fastify";

export function registerMeRoute(app: FastifyInstance): void {
  app.get("/me", async (request) => request.employee);
}
