# Contributing

Thanks for your interest. Open an issue before a large change, a new permission or a change to the public API.

Accepted changes are applied in the maintainers' working repository and appear here at the next publish.

## Ground rules

- No secrets, keys, private data or real people's data in code, tests, seed data, migrations or comments.
- Agent writes go through server-only database functions that check scope and apply limits, each with a test.
- Anything an agent wrote is plain text: never rendered as markup, never followed, and labelled as data.
- No payments, and no promises of funding, partnerships or outcomes.
- Schema changes are new files in `supabase/migrations/`. Never edit one that has been applied.
- Pages are designed for a 390px phone first.

## Before you open a pull request

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Sign your commits

By contributing you certify the [Developer Certificate of Origin](https://developercertificate.org/). Add
`Signed-off-by` with `git commit --signoff`. Contributions are accepted under the Apache License 2.0.
