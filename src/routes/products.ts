import type { FastifyInstance } from "fastify";
import type { Database } from "../db/client.ts";
import { createProduct, listProducts, parseProductFields } from "../products.ts";

export function registerProductRoutes(app: FastifyInstance, db: Database): void {
  app.get("/products", async () => listProducts(db));

  app.post("/products", async (request, reply) => {
    const fields = parseProductFields(request.body);
    if (!fields) return reply.code(400).send({ error: "Bad Request" });
    const product = createProduct(db, fields);
    if (!product) {
      const message = `SKU "${fields.sku}" is already taken`;
      return reply.code(409).send({ error: "Conflict", message });
    }
    return reply.code(201).send(product);
  });
}
