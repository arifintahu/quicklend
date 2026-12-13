# Security

QuickLend holds user funds in smart contracts, so security reports get priority.

## Reporting a vulnerability

Please **do not open a public issue**. Report privately through
[GitHub security advisories](https://github.com/arifintahu/quicklend/security/advisories/new)
with a description, the affected contract or file, and steps or a test that reproduces it.
You should get a reply within a few days.

## Status

- Deployed only to testnets. There is no mainnet deployment and no real value at stake.
- Not yet audited by a third party. Internal reviews, their findings and fixes are in
  [packages/contracts/SECURITY_AUDIT.md](packages/contracts/SECURITY_AUDIT.md), with regression
  tests in `packages/contracts/test/audit/`.
- The work that must happen before mainnet is listed in the README under
  [Before mainnet](README.md#before-mainnet).
