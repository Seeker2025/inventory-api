# 03: Log out and replace Sessions

**What to build:** An Employee can log out, which ends the current Session on the server and not just in the browser. Logging in again in the same browser replaces its previous Session, and expired Sessions don't pile up in the database.

Spec: `.scratch/employee-auth/spec.md` (API contract, Sessions).

**Blocked by:** 02 (Create an Employee and log in)

**Status:** ready-for-agent

- [ ] `POST /logout` returns `204`, clears the cookie and deletes the current Session; the old cookie then gets `401`
- [ ] The Employee's other Sessions keep working after logout
- [ ] `POST /logout` without a valid Session returns `401`
- [ ] A successful login with an existing Session cookie ends that Session and creates a new one
- [ ] A failed login leaves the existing Session working
- [ ] A successful login deletes all expired Sessions from the database
