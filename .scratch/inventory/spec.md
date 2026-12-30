# Inventory

Terms are defined in `GLOSSARY.md`. The reasons for deriving Stock from Movements are in ADR-0002.

## Problem Statement

Employees can log in to the API, but it doesn't keep the shop's inventory yet. They can't look up which Products the warehouse keeps, how much of each is there now, or what needs to be reordered. When a quantity looks wrong, nothing shows how it came about or who recorded it.

## Solution

Employees keep a list of Products and record every Receipt and Write-off through the API. The API shows the current Stock of all Products, marks the ones that have fallen below their Minimum Stock, and gives the full history of Movements for each Product, including who recorded each one.

**Stock can never be negative.** A Write-off that exceeds the Product's Stock is refused and nothing is recorded.

## User Stories

### Products

1. As an Employee, I want to create a Product with a name, an SKU and a unit of measure, so that I can record its Movements.
2. As an Employee, I want an SKU that is already taken to be refused regardless of case, so that one code never means two Products.
3. As an Employee, I want to choose the unit from a fixed list, so that the same unit is never written in different ways.
4. As an Employee, I want to change a Product's name or SKU, even after it has Movements, so that I can fix mistakes.
5. As an Employee, I want to change a Product's unit while it has no Movements, so that I can fix a wrong choice.
6. As an Employee, I want a unit change to be refused once the Product has Movements, so that recorded quantities keep their meaning.
7. As an Employee, I want to set, change or remove a Product's Minimum Stock, so that the reorder mark matches the shop's needs.

### Movements

8. As an Employee, I want to record a Receipt, so that the Product's Stock grows by what arrived.
9. As an Employee, I want to record a Write-off, so that the Product's Stock falls by what left.
10. As an Employee, I want a Write-off that exceeds the Stock to be refused, so that Stock is never negative.
11. As an Employee, I want that refusal to tell me the available Stock, so that I know how much I can write off.
12. As an Employee, I want to record fractional quantities for Products measured in `kg`, `l` or `m`, so that the records are exact.
13. As an Employee, I want fractional quantities refused for Products measured in `pcs`, so that nobody records half a piece.
14. As an Employee, I want to add a note to a Movement, so that others understand why it was recorded.
15. As an Employee, I want to correct a mistake with an opposite Movement, so that the history stays complete.

### Stock and history

16. As an Employee, I want to see the current Stock of all Products in one list, including those with none, so that I know what the warehouse has.
17. As an Employee, I want Products whose Stock is below their Minimum Stock to be marked, so that I know what to reorder.
18. As an Employee, I want Products without a Minimum Stock never to be marked, so that the marks stay meaningful.
19. As an Employee, I want to see a Product's Movements, newest first, so that I can explain its Stock.
20. As an Employee, I want to page back through older Movements, so that I can reach the whole history.
21. As the Owner, I want each Movement to show the Employee who recorded it, even if they have since been deactivated, so that I know whom to ask.
22. As the Owner, I want the inventory to be available only to logged-in Employees, so that outsiders can't read or change it.

## Implementation Decisions

### Access

- Every route below requires a Session, through the existing closed-by-default authentication. All Employees have the same rights.
- The author of a Movement is always the logged-in Employee, never a value from the request.

### API

| Route | Purpose |
| --- | --- |
| `POST /products` | Create a Product |
| `PATCH /products/:id` | Change the name, SKU, unit or Minimum Stock |
| `GET /products` | List all Products with their Stock |
| `POST /products/:id/receipts` | Record a Receipt |
| `POST /products/:id/write-offs` | Record a Write-off |
| `GET /products/:id/movements` | List a Product's Movements |

- `GET /products` returns every Product in one response, ordered by name, including those with zero Stock. It has no paging, search or filters.
- Each Product in the list has `needsReorder`. It is `true` only when a Minimum Stock is set and Stock is strictly below it. Stock equal to the Minimum Stock isn't marked.
- `GET /products/:id/movements` returns up to 50 Movements, newest first. The `before` query parameter takes a Movement's id and returns the ones older than it.
- Each Movement has its id, type, quantity, note, time and author (the Employee's id and username).

### Rules for fields

- **Name**: required, trimmed, 1 to 200 characters. Names may repeat.
- **SKU**: required, 1 to 64 characters: Latin letters, digits, `.`, `_`, `-` and `/` only. It is stored in upper case and is unique, so `ab-1` and `AB-1` are the same SKU.
- **Unit**: required, one of `pcs`, `kg`, `l`, `m`. It can't be changed once the Product has a Movement.
- **Quantity**: a number greater than 0 and at most 1,000,000. For `pcs` it must be whole; for other units it can have up to three decimal places. Extra decimal places are refused, not rounded.
- **Minimum Stock**: optional, under the same rules as a quantity. `null` removes it. Changing the unit to `pcs` while the resulting Minimum Stock is fractional is refused.
- **Note**: optional on both Receipts and Write-offs, up to 500 characters.
- **Time**: set by the server when the Movement is recorded. Movements can't be backdated.

### Errors

- **400**: the data breaks one of the rules for fields.
- **401**: there is no valid Session, as everywhere else.
- **404**: the Product doesn't exist.
- **409**: the SKU is taken, the unit can no longer be changed, or the Stock is insufficient. The response explains which. For insufficient Stock it also contains the available Stock.

### Data

- Two new tables, for Products and for Movements, are added by a Drizzle migration. A Movement refers to its Product and to the Employee who recorded it.
- Quantities and Minimum Stock are stored as whole thousandths of the unit, so sums are exact. The API accepts and returns them in the unit itself, for example `1.25`.
- Stock isn't stored. It is calculated from the Product's Movements (ADR-0002).
- Movements are never updated or deleted, and the API offers no way to do it.

### Stock can't be negative

- A Product's Stock must be zero or more at all times. No request may break this rule.
- A Write-off of the entire Stock is allowed and leaves it at zero. Anything above the Stock is refused with 409, and no Movement is recorded.
- The Stock check and the insert run in one `immediate` transaction, so that simultaneous Write-offs can't both pass the check. The check that a unit can still be changed runs in one transaction with the change for the same reason.

## Testing Decisions

- **Seam**: HTTP through `app.inject`, with a separate in-memory database for each test. This is the existing seam, provided by `useTestApp` in `test/support.ts`, and it is the only one this feature needs.
- Tests check external behaviour: they send requests as a logged-in Employee and look at status codes and response bodies. They don't query the new tables or call internal functions. Stock is checked through `GET /products` and Movements through `GET /products/:id/movements`.
- Employees are created and deactivated in test setup with the existing functions, because the API has no routes for that.
- Prior art: `test/login.test.ts`, `test/logout.test.ts` and `test/access.test.ts`.
- Behaviour to cover:
  - Stock is never negative: a Write-off above the Stock gets 409 with the available Stock, and both the Stock and the history stay unchanged. A Write-off of the entire Stock succeeds.
  - When several Write-offs sent together exceed the Stock, only those that fit are recorded.
  - Fractional quantities: accepted for `kg`, `l` and `m`, refused for `pcs`, refused with more than three decimal places, and summed exactly (0.1 + 0.2 = 0.3).
  - The unit can be changed before the first Movement and not after it.
  - An SKU that differs only in case is taken, both on creation and on change.
  - `needsReorder` with Stock below, equal to and above the Minimum Stock, and without one.
  - History order, paging with `before`, and that it contains only the requested Product's Movements.
  - The author is the logged-in Employee and is still shown after they are deactivated.
  - The limits of each field, unknown Products, and requests without a Session.

## Out of Scope

- Documents with several lines, such as one Receipt for a whole delivery
- Prices, suppliers and reservations
- Notifications about low Stock; the `needsReorder` mark is the only signal
- Deleting or archiving Products
- Changing, deleting or backdating Movements
- A list of reasons for Write-offs
- Conversion between units, such as boxes to pieces
- Recognising repeated requests: a Movement sent twice is recorded twice and corrected by an opposite one
- More than one warehouse
- Paging, search and filters in the list of Products

## Further Notes

- The Stock list and the Product list are deliberately the same request, so there is no separate `/stock` route.
- SKUs are limited to Latin letters because Cyrillic look-alikes, such as "А" and "A", would let two SKUs that look the same coexist.
- A correction can itself be refused. If 100 was received instead of 10 and more than 10 has since been written off, a Write-off of 90 would exceed the Stock.
