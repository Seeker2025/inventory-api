import type { FastifyInstance } from "fastify";
import { loggedInEmployee } from "../access.ts";
import type { Database } from "../db/client.ts";
import { parseMovementFields, recordReceipt } from "../movements.ts";
import { findProduct } from "../products.ts";

export function registerMovementRoutes(app: FastifyInstance, db: Database): void {
  app.post<{ Params: { id: string } }>("/products/:id/receipts", async (request, reply) => {
    const product = findProduct(db, request.params.id);
    if (!product) return reply.code(404).send({ error: "Not Found" });
    const fields = parseMovementFields(request.body, product.unit);
    if (!fields) return reply.code(400).send({ error: "Bad Request" });
    const receipt = recordReceipt(db, product, fields, loggedInEmployee(request));
    return reply.code(201).send(receipt);
  });
}
