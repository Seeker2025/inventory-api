import type { FastifyInstance } from "fastify";
import { loggedInEmployee } from "../access.ts";
import type { Database } from "../db/client.ts";
import { parseId } from "../ids.ts";
import { listMovements, parseMovementFields, recordReceipt, recordWriteOff } from "../movements.ts";
import { findProduct } from "../products.ts";

export function registerMovementRoutes(app: FastifyInstance, db: Database): void {
  app.get<{
    Params: { id: string };
    Querystring: { before?: unknown };
  }>("/products/:id/movements", async (request, reply) => {
    const product = findProduct(db, request.params.id);
    if (!product) return reply.code(404).send({ error: "Not Found" });
    if (request.query.before === undefined) return listMovements(db, product);
    const before = parseId(request.query.before);
    if (before === undefined) return reply.code(400).send({ error: "Bad Request" });
    return listMovements(db, product, before);
  });

  app.post<{ Params: { id: string } }>("/products/:id/receipts", async (request, reply) => {
    const product = findProduct(db, request.params.id);
    if (!product) return reply.code(404).send({ error: "Not Found" });
    const fields = parseMovementFields(request.body, product.unit);
    if (!fields) return reply.code(400).send({ error: "Bad Request" });
    const receipt = recordReceipt(db, product, fields, loggedInEmployee(request));
    return reply.code(201).send(receipt);
  });

  app.post<{ Params: { id: string } }>("/products/:id/write-offs", async (request, reply) => {
    const product = findProduct(db, request.params.id);
    if (!product) return reply.code(404).send({ error: "Not Found" });
    const fields = parseMovementFields(request.body, product.unit);
    if (!fields) return reply.code(400).send({ error: "Bad Request" });
    const result = recordWriteOff(db, product, fields, loggedInEmployee(request));
    if (!result.recorded) {
      const message = "The Write-off exceeds the Stock";
      const { availableStock } = result;
      return reply.code(409).send({ error: "Conflict", message, availableStock });
    }
    return reply.code(201).send(result.writeOff);
  });
}
