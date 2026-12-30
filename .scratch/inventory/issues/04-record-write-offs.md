# 04: Record Write-offs

**What to build:** A logged-in Employee records a Write-off for a Product, with an optional note, and its Stock falls. Stock can never be negative: a Write-off that exceeds it is refused and nothing is recorded. See `../spec.md`.

**Check with a request:** `POST /products/:id/write-offs` lowers the Stock in `GET /products`; one that exceeds the Stock gets 409.

**Blocked by:** 03 (Movement history), which is used to check that a refused Write-off leaves no trace

**Status:** done

- [x] `POST /products/:id/write-offs` records a Write-off and returns it in the same form as a Receipt
- [x] The Write-off lowers the Stock and appears in the Product's history with its type and author
- [x] A Write-off that exceeds the Stock gets 409 with an explanation and the available Stock; the Stock and the history stay unchanged
- [x] A Write-off of the entire Stock succeeds and leaves it at zero
- [x] When several Write-offs sent together exceed the Stock, only those that fit are recorded
- [x] The Stock check and the insert run in one `immediate` transaction
- [x] The quantity and the note follow the same rules as in a Receipt
- [x] An unknown Product gets 404, and a request without a valid Session gets 401
