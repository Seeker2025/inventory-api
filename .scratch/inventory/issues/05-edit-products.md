# 05: Edit Products

**What to build:** A logged-in Employee changes a Product's name, SKU or unit. The unit can be changed only while the Product has no Movements. See `../spec.md`.

**Check with a request:** `PATCH /products/:id`, then `GET /products` shows the change; changing the unit after a Receipt gets 409.

**Blocked by:** 02 (Record Receipts and see Stock)

**Status:** ready-for-agent

- [ ] `PATCH /products/:id` changes only the fields that were sent and returns the Product
- [ ] Each field follows the same rules as on creation; invalid data gets 400
- [ ] The name and the SKU can be changed even after the Product has Movements
- [ ] An SKU taken by another Product, in any case, gets 409 with an explanation
- [ ] A Product can be sent its own SKU, in any case, without a conflict
- [ ] The unit can be changed while the Product has no Movements
- [ ] Changing the unit of a Product with Movements gets 409 with an explanation; sending its current unit is accepted
- [ ] A refused request changes none of the fields
- [ ] The check for Movements and the change run in one `immediate` transaction
- [ ] An unknown Product gets 404, and a request without a valid Session gets 401
