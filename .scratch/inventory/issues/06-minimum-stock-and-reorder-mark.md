# 06: Minimum Stock and reorder mark

**What to build:** A logged-in Employee sets an optional Minimum Stock for a Product, and the list of Products marks those whose Stock has fallen below it. See `../spec.md`.

**Check with a request:** set a Minimum Stock with `PATCH /products/:id`, then `GET /products` shows `needsReorder: true` until a Receipt raises the Stock to the minimum.

**Blocked by:** 05 (Edit Products)

**Status:** ready-for-agent

- [ ] The Minimum Stock can be set on creation, changed later, and removed with `null`
- [ ] It follows the same rules as a quantity: greater than 0, at most 1,000,000, whole for `pcs`, up to three decimal places for other units; anything else gets 400
- [ ] `GET /products` shows each Product's Minimum Stock, or `null` if it has none, and `needsReorder`
- [ ] `needsReorder` is `true` when the Stock is below the Minimum Stock, and `false` when it is equal or above
- [ ] `needsReorder` is always `false` for a Product without a Minimum Stock
- [ ] Changing the unit to `pcs` gets 400 if the resulting Minimum Stock is fractional; sending a whole one or `null` in the same request is accepted
- [ ] Products created before this ticket keep working and have no Minimum Stock
