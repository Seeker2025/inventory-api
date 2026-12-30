# Employee authentication

Status: ready-for-agent

Terms such as Employee, Deactivated Employee, Owner and Session are used as defined in `GLOSSARY.md`.

## Problem Statement

The inventory API has no notion of who is calling it. Any endpoint added to it would be open to everyone who can reach the server. The Owner needs only the shop's Employees to have access, and needs to be able to take that access away as soon as someone leaves.

## Solution

Employees log in with a username and password. The server creates a Session in the database and puts its token in a cookie, which the browser sends with each request. A Session lasts seven days from login and is not extended. Logging out deletes it from the database.

Without authentication, only `GET /health` and login (`POST /login`) are available. There is no registration endpoint: the Owner creates Employee records with a CLI command. Every other endpoint, including those added later, requires authentication by default.

The Owner manages access on the server with three CLI commands: create an Employee, change an Employee's password, and deactivate an Employee.

## User Stories

### Logging in

1. As an Employee, I want to log in with my username and password, so that I can use the inventory API.
2. As an Employee, I want my username to work regardless of letter case, so that automatic capitalisation on my phone doesn't stop me logging in.
3. As an Employee, I want to stay logged in for seven days, so that I don't have to enter my password every shift.
4. As an Employee, I want to be logged in on several devices at once, so that I can use both my phone and the warehouse computer.
5. As an Employee, I want a clear "invalid credentials" response when login fails, so that I know to try again.
6. As an Employee, I want a mistyped password not to end the Session I already have in this browser, so that a failed login costs me nothing.
7. As an Employee, I want a new login in the same browser to replace the previous Session, so that no forgotten Session is left behind.
8. As an Employee, I want a successful login to reset my failed attempts, so that earlier typos don't lock me out later.
9. As an Employee who has made too many failed attempts, I want to be told how long to wait, so that I know when to try again.

### Using the API

10. As an Employee, I want my browser to authenticate each request automatically, so that I don't have to log in for every action.
11. As a frontend developer, I want to ask the API who is logged in, so that the interface can restore its state after a page reload.
12. As a frontend developer, I want every request without a valid Session to get the same `401`, so that I can send the Employee to the login page from one place.
13. As an Employee, I want a `404` for a URL that doesn't exist while I'm logged in, so that a wrong address isn't mistaken for a login problem.

### Logging out

14. As an Employee, I want to log out, so that the next person at a shared computer can't act as me.
15. As an Employee, I want logout to delete the Session on the server, so that a copied cookie stops working too.
16. As an Employee, I want logout to end only the current Session, so that my other devices stay logged in.

### Managing Employees

17. As the Owner, I want to create an Employee from the command line, so that only people I choose get access.
18. As the Owner, I want to create the first Employee on a new installation, so that the API is usable without a special setup step.
19. As the Owner, I want to create an Employee for myself, so that I can log in like everyone else.
20. As the Owner, I want to be told when a username is already taken or invalid, so that I can choose another one.
21. As the Owner, I want to change an Employee's password, so that someone who has forgotten it can log in again.
22. As the Owner, I want a password change to end all of that Employee's Sessions, so that anyone who knew the old password loses access.
23. As the Owner, I want to deactivate an Employee, so that someone who has left can no longer log in.
24. As the Owner, I want deactivation to end all of that Employee's Sessions immediately, so that they don't keep access for up to seven days.
25. As the Owner, I want a Deactivated Employee's record to be kept, so that future inventory operations can still refer to the person who performed them.
26. As the Owner, I want a Deactivated Employee's username to stay taken, so that two people are never confused in the records.
27. As the Owner, I want to type passwords at a hidden prompt and repeat them, so that they aren't visible on screen and typos are caught.
28. As the Owner, I want to pipe a password into the command, so that I can run it from a script.
29. As the Owner, I want passwords never to be accepted as command arguments, so that they don't end up in the terminal history.

### Security and operation

30. As the Owner, I want password guessing to be limited, so that weak spots in someone's password are harder to exploit.
31. As the Owner, I want login failures not to reveal whether a username exists, so that outsiders can't find out who works here.
32. As the Owner, I want a leaked database file or backup to contain neither passwords nor usable Session tokens, so that a leak doesn't give anyone access.
33. As the Owner, I want expired Sessions to be removed from the database, so that they don't pile up.
34. As the operator of the server, I want `GET /health` to work without authentication, so that monitoring needs no credentials.
35. As a developer, I want new endpoints to require authentication by default, so that forgetting to protect one doesn't expose it.
36. As a developer, I want to turn off the cookie's `Secure` attribute locally, so that I can work over plain HTTP.
37. As a developer, I want an invalid cookie setting to stop the server at startup, so that a typo doesn't silently weaken security.

## Implementation Decisions

### Access rule

- Without authentication, only `GET /health` and `POST /login` are available. There is no registration endpoint; the Owner creates Employee records with a CLI command.
- Authentication is enforced once for the whole application, not per route. A route is public only if it is explicitly marked as such.
- A request without a valid Session gets `401`, including requests to unknown URLs. An authenticated request to an unknown URL gets `404`.
- `POST /logout` is not public, so calling it without a valid Session returns `401`.
- `GET /health` must keep its current behaviour, including `503` when the database is unavailable. Public routes therefore must not depend on a Session lookup.
- There are no roles. The Owner logs in as an ordinary Employee.

### API contract

| Endpoint | Request | Success | Errors |
| --- | --- | --- | --- |
| `POST /login` | JSON `{ username, password }` | `200`, Session cookie, `{ id, username }` | `400`, `401`, `429` |
| `POST /logout` | none | `204`, cookie cleared | `401` |
| `GET /me` | none | `200`, `{ id, username }` | `401` |

- `400` means the login body is malformed: not valid JSON, or a field is missing or not a string. Well-formed credentials that break the username or password rules get the ordinary `401`.
- An unknown username, a wrong password and a Deactivated Employee all produce an identical `401`. A password hash is computed in every case, so that response time doesn't reveal which one it was.
- `429` includes a `Retry-After` header.

### Schema

- **Employees**: id, unique username stored in lower case, password hash with its salt and parameters, creation time, and deactivation time (empty while active).
- **Sessions**: unique token hash, reference to the Employee, and expiry time.
- These are the project's first tables and come with its first Drizzle migration. They follow ADR-0001 (SQLite).

### Sessions

- The token is 32 cryptographically random bytes. The cookie holds the token; the database holds only its SHA-256 hash.
- A Session expires seven days after login. It is never extended. Expiry is checked on every authenticated request.
- The cookie is `HttpOnly` and `SameSite=Strict`, applies to the whole site, and expires together with the Session.
- The cookie is `Secure` by default. The `COOKIE_SECURE` environment variable can turn this off for local use over HTTP. It accepts only `true` or `false`; any other value stops the server at startup, as an invalid `PORT` does today. It is documented alongside the existing variables.
- An Employee can have any number of Sessions. Logout deletes only the current one.
- A successful login from a browser that already has a Session deletes that Session and creates a new one. A failed login leaves it untouched.
- Each successful login also deletes all expired Sessions. There is no scheduler.
- Immediately before creating a Session, in the same transaction, the server checks again that the Employee is active and that the password hash hasn't changed since it was verified. Otherwise a login started before a deactivation or password change could create a Session after it. If the check fails, the response is the ordinary `401`.

### Passwords and usernames

- Passwords are hashed with asynchronous `scrypt` from Node's built-in crypto module, with a separate random salt for each password.
- A password is 12–128 characters, with no composition rules.
- A username is 3–32 characters: Latin letters, digits, `.`, `_` and `-`. It is converted to lower case both when stored and at login.

### Login attempt limit

- Five failed attempts are allowed per username and IP address in 15 minutes. After that, login returns `429`, even with the correct password, until the 15 minutes have passed.
- Attempts are counted before the password is checked, so that parallel requests can't get around the limit. A successful login resets the counter.
- Counters are kept in process memory, which is enough for the single server process described in ADR-0001. They reset on restart. Expired counters are removed so that memory doesn't grow without bound.
- In production a reverse proxy on the same machine terminates HTTPS. `X-Forwarded-For` is trusted only when the connection comes from a loopback address.

### CLI

- There are three commands: create an Employee, change an Employee's password, and deactivate an Employee. The username is passed as an argument.
- Changing a password or deactivating an Employee deletes all of that Employee's Sessions in the same transaction as the change.
- When stdin is a terminal, the password is requested at a hidden prompt and must be entered twice. When it isn't, the password is read from stdin with no prompt or repetition, and one trailing line break is dropped. A password is never accepted as an argument.
- The commands use the same database setting as the server and apply pending migrations first, so that the first Employee can be created before the server has ever run.
- Changing the password of a Deactivated Employee, or deactivating them again, is refused with a clear message and a non-zero exit code, and changes nothing. This keeps the original deactivation time and doesn't suggest that a new password restores access.
- An invalid or taken username, an unknown Employee, an invalid password or mismatched entries produce a clear message and a non-zero exit code, and change nothing.
- The logic of each command is separate from argument parsing and prompting, so that tests can call it directly.

## Testing Decisions

- **Agreed seam:** HTTP through `app.inject`, with a separate in-memory database for each test. This is the only main seam for the feature.
- A good test checks external behaviour: status codes, response bodies, cookies, and what a later request can do. It doesn't inspect internal functions or how they call one another.
- **Prior art:** the existing health endpoint tests already build the application on an in-memory database and call it through `app.inject`. Tests for this feature must also apply the migrations.
- **CLI:** tests call the functions behind the commands against the test's database, then check the result over HTTP. For example, after deactivation, a request with a previously valid cookie gets `401`. Choosing between the prompt and stdin is a thin layer around these functions.
- **Time:** the seven-day expiry and the 15-minute limit are tested with a fake clock, not by waiting.
- **Storage:** the promise that neither passwords nor tokens are stored in readable form can't be seen over HTTP, so a test may read the database for this one purpose.

Behaviour to cover:

- **Access rule:** `GET /health` works without a Session; a newly registered, unmarked route returns `401` without one; an unknown URL returns `401` without a Session and `404` with one.
- **Login:** success, username letter case, cookie attributes with `Secure` on and off, malformed bodies, and identical `401` responses for all three failure causes.
- **Sessions:** valid just before seven days and invalid after, not extended by use, several at once, replacement on repeated login, no effect from a failed login, and removal of expired ones.
- **Logout:** the old cookie stops working, the cookie is cleared, and other Sessions continue.
- **Attempt limit:** `429` with `Retry-After` after five failures, including parallel ones; recovery after 15 minutes; reset on success; separate counters per username and IP address.
- **Employee management:** creation, validation, duplicate usernames, and the end of all Sessions after a password change or deactivation.
- **Configuration:** the default for `COOKIE_SECURE` and rejection of invalid values.

## Out of Scope

- A registration endpoint, invitations, or any other way to create an Employee through the API.
- Roles and permissions.
- Changing one's own password through the API.
- Reactivating a Deactivated Employee, and deleting Employees.
- Listing Employees or Sessions, and logging out of all devices at once.
- Email addresses, email messages and password reset links.
- Cross-origin clients: CORS and CSRF tokens.
- Setting up the reverse proxy and HTTPS.

## Further Notes

- The cookie settings assume a browser frontend on the same site as the API. A frontend on another site would require revisiting `SameSite`, CORS and CSRF protection.
- The attempt limit depends on the proxy setting `X-Forwarded-For`. Without it, all clients appear to share one IP address, and one person's failed attempts could block an Employee's login from everywhere.
- Moving to several server processes would require shared storage for the attempt counters. ADR-0001 would need to be revisited then as well.
