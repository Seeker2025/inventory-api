# 01: Create and list Products

**What to build:** A logged-in Employee creates a Product with a name, an SKU and a unit, and sees all Products in one list ordered by name. Stock and Minimum Stock come in later tickets and don't appear in responses yet. See `../spec.md`.

**Check with a request:** `POST /products`, then `GET /products` shows the new Product.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `POST /products` creates a Product and returns it with its id
- [x] `GET /products` returns all Products ordered by name
- [x] The name is trimmed and must be 1 to 200 characters; two Products may share a name
- [x] The SKU must be 1 to 64 characters: Latin letters, digits, `.`, `_`, `-` and `/`; it is stored and returned in upper case
- [x] An SKU that is already taken, in any case, gets 409 with an explanation
- [x] The unit must be `pcs`, `kg`, `l` or `m`
- [x] Missing or invalid data gets 400 and creates nothing
- [x] Both routes return 401 without a valid Session
