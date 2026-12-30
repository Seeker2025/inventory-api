import type { FastifyInstance } from "fastify";
import type { Database } from "../db/client.ts";
import {
  createProduct,
  findProduct,
  listProducts,
  parseProductChanges,
  parseProductFields,
  updateProduct,
} from "../products.ts";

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

  app.patch<{ Params: { id: string } }>("/products/:id", async (request, reply) => {
    const product = findProduct(db, request.params.id);
    if (!product) return reply.code(404).send({ error: "Not Found" });
    const changes = parseProductChanges(request.body, product);
    if (!changes) return reply.code(400).send({ error: "Bad Request" });
    const result = updateProduct(db, product, changes);
    if (!result.updated) {
      const message =
        result.reason === "sku-taken"
          ? `SKU "${changes.sku}" is already taken`
          : "The unit can't be changed because the Product has Movements";
      return reply.code(409).send({ error: "Conflict", message });
    }
    return result.product;
  });
}
