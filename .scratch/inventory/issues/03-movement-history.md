# 03: Movement history

**What to build:** A logged-in Employee sees a Product's Movements, newest first, with who recorded each one, and can page back to the oldest. See `../spec.md`.

**Check with a request:** record several Receipts, then `GET /products/:id/movements` lists them, newest first.

**Blocked by:** 02 (Record Receipts and see Stock)

**Status:** ready-for-agent

- [ ] `GET /products/:id/movements` returns up to 50 of the Product's Movements, newest first
- [ ] Each Movement has its id, type, quantity, note, time and author (id and username)
- [ ] `before` takes a Movement's id and returns the ones older than it, so the whole history can be reached with no gaps or repeats
- [ ] An invalid `before` gets 400
- [ ] Other Products' Movements never appear
- [ ] A Product without Movements has an empty history
- [ ] The author is still shown after they are deactivated
- [ ] An unknown Product gets 404, and a request without a valid Session gets 401
