# Contributing

Thanks for helping. A few things keep changes easy to review:

1. Open an issue first for anything bigger than a small fix, so we agree on the approach.
2. Branch from `main` with a name like `feat/<slug>` or `fix/<slug>`, and use
   [Conventional Commits](https://www.conventionalcommits.org) (`fix(api): ...`).
3. Follow the architecture and coding standards in [CLAUDE.md](CLAUDE.md). Changes to
   fund-moving contract code need unit and fuzz tests, and invariant tests if accounting changes.
4. Before opening a PR, make sure these pass (see [DEVELOPMENT.md](DEVELOPMENT.md)):
   `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
5. In the PR, say what changed, why, and how you verified it.

Security issues: please follow [SECURITY.md](SECURITY.md) instead of opening an issue.
