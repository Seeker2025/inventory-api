# 05: Change a password and deactivate an Employee

**What to build:** The Owner can change an Employee's password or deactivate an Employee with CLI commands. Either one ends all of that Employee's Sessions immediately. A Deactivated Employee can no longer log in, but their record and username are kept.

Spec: `.scratch/employee-auth/spec.md` (Schema, Sessions, CLI).

**Blocked by:** 02 (Create an Employee and log in)

**Status:** ready-for-agent

- [ ] After a password change, all of the Employee's previous cookies get `401`, the old password no longer works and the new one does
- [ ] After deactivation, all of the Employee's previous cookies get `401`, and login returns the same `401` as a wrong password
- [ ] Each command changes the record and deletes the Sessions in one transaction
- [ ] A login started before a password change or deactivation can't create a Session after it
- [ ] Other Employees' Sessions are not affected
- [ ] A Deactivated Employee's username can't be used for a new Employee
- [ ] The password is entered in the same way as in the create command
- [ ] An unknown Employee, an invalid password or mismatched entries produce a clear message and a non-zero exit code, and change nothing
