# 01: Closed by default

**What to build:** Every request is refused with `401` unless its route is explicitly marked as public. `GET /health` is marked public and keeps working as it does today. An endpoint added later is protected without its author doing anything. Nobody can authenticate yet; that comes with ticket 02.

Spec: `.scratch/employee-auth/spec.md` (Access rule).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `GET /health` returns `200` without authentication, and still returns `503` when the database is unavailable
- [ ] A newly registered route with no marking returns `401`, and its handler doesn't run
- [ ] A route explicitly marked as public is available without authentication
- [ ] A request to an unknown URL returns `401`, with the same body as any other `401`
- [ ] The rule is enforced in one place for the whole application, not per route
