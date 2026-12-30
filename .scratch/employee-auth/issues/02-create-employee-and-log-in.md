# 02: Create an Employee and log in

**What to build:** The Owner creates an Employee with a CLI command. That Employee logs in, receives a Session cookie, and can use protected endpoints for seven days. `GET /me` shows who is logged in. There is no registration endpoint.

Spec: `.scratch/employee-auth/spec.md` (API contract, Schema, Sessions, Passwords and usernames, CLI).

**Blocked by:** 01 (Closed by default)

**Status:** ready-for-agent

- [ ] The create command works on a new installation before the server has ever run
- [ ] In a terminal, the command asks for the password at a hidden prompt, twice; otherwise it reads it from stdin with no prompt or repetition and drops one trailing line break; it never accepts a password as an argument
- [ ] An invalid or taken username, an invalid password or mismatched entries produce a clear message and a non-zero exit code, and change nothing
- [ ] `POST /login` is public and returns `200`, `{ id, username }` and the cookie; the username's letter case doesn't matter
- [ ] A malformed body returns `400`; an unknown username and a wrong password return an identical `401`, and a password hash is computed in both cases
- [ ] `GET /me` returns `200` and `{ id, username }` with a valid Session, and `401` without one
- [ ] An unknown URL returns `404` with a valid Session
- [ ] A Session works just before seven days have passed, stops working after that, and isn't extended by use; an Employee can have several at once
- [ ] The cookie is `HttpOnly`, `SameSite=Strict`, applies to the whole site, expires with the Session, and is `Secure` unless `COOKIE_SECURE=false`; any value other than `true` or `false` stops the server at startup; the variable is documented
- [ ] The database holds neither readable passwords nor usable Session tokens
