# Security Policy

## Status

PairLock Vault is pre-release software. It has not been deployed to a public network and has not been
audited by a third party.

## Reporting a vulnerability

Please report vulnerabilities privately through
[GitHub Security Advisories](https://github.com/pairlock-dev/PairLock-Vault/security/advisories/new).
Do not open a public issue or pull request for a security problem.

Include, where possible:

- the affected component (contract, CLI, web dashboard, release pipeline),
- a description of the impact,
- steps or a test case that reproduce it (a Foundry test is ideal).

## Response targets

| Stage | Target |
|---|---|
| Acknowledgement | 3 business days |
| Initial assessment | 10 business days |
| Fix or mitigation plan | depends on severity, shared with the reporter |

We will credit reporters in the release notes unless they prefer to remain anonymous.

## Scope

In scope:

- `contracts/src/Vault.sol`
- the `pairlock` CLI in `cli/`
- the web dashboard in `app/`, including record encryption and transaction construction
- `.github/workflows/` (release integrity)

Out of scope:

- vulnerabilities in third-party wallets, RPC providers or browsers
- attacks that require full control of the user's machine while the record password is entered
- loss of a record file and all of its backups (funds are unrecoverable by design)
