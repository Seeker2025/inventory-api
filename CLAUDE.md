## Agent skills

### Issue tracker

Issues and specs are local markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

Don't read the specs or tickets of finished features in `.scratch/` unless the user explicitly asks. Finished features: `employee-auth`, `inventory`.

### Triage labels

The five default triage roles, recorded on each issue's `Status:` line. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Ticket workflow

After `implement`, the ticket waits for the user's review. Mark it done only when the user says the review has passed. Then:

1. Commit all of the ticket's uncommitted changes.
2. Close the ticket:
   - **Markdown file**: set its `Status:` to `done`, commit that change, then push the commits.
   - **GitHub Issues**: push the commits, then close the issue.

Write commit messages in English, in Conventional Commits format. In a ticket's commits, include its number and name (e.g. `01-register`), or the issue number for GitHub Issues (e.g. `#42`).
