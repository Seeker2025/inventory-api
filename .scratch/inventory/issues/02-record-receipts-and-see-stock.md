# 02: Record Receipts and see Stock

**What to build:** A logged-in Employee records a Receipt for a Product, with an optional note, and the list of Products shows each Product's current Stock. Stock is calculated from Movements and isn't stored (ADR-0002). See `../spec.md`.

**Check with a request:** `POST /products/:id/receipts`, then `GET /products` shows the increased Stock.

**Blocked by:** 01 (Create and list Products)

**Status:** ready-for-agent

- [ ] `POST /products/:id/receipts` records a Receipt and returns it with its id, type, quantity, note, time and author (id and username)
- [ ] The author is the logged-in Employee and the time is set by the server; neither can be set by the request
- [ ] `GET /products` shows the Stock of every Product, including zero for those without Movements
- [ ] The quantity must be a number greater than 0 and at most 1,000,000
- [ ] A fractional quantity gets 400 for `pcs`; for `kg`, `l` and `m` up to three decimal places are accepted
- [ ] More than three decimal places gets 400 and isn't rounded
- [ ] Fractions are summed exactly: Receipts of 0.1 and 0.2 give a Stock of 0.3
- [ ] The note is optional and at most 500 characters
- [ ] Invalid data gets 400 and records nothing
- [ ] An unknown Product gets 404, and a request without a valid Session gets 401
