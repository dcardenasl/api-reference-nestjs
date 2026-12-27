# Security policy

This repository is a reference implementation, not a hosted service. Security reports are still welcome.

## Reporting a vulnerability

Report vulnerabilities privately, using GitHub's "Report a vulnerability" option in the Security tab of this
repository (private vulnerability reporting). Do not open a public issue, pull request or discussion for a
vulnerability, because that discloses it before a fix exists.

Include the affected version or commit, the steps to reproduce, and the impact you expect.

## What to expect

- An acknowledgement of your report within a few days.
- A fix or a documented decision, and credit if you want it, once the report is confirmed.
- Please allow time for a fix before you disclose the issue publicly.

## Scope

In scope: authentication and token handling, authorization (roles, last active administrator), input validation,
the CSV export, and dependency vulnerabilities that affect the API.

Out of scope: the default credentials in `compose.yaml` and the example values in the README, which are for local
use only. Do not use them in any shared environment.

## Supported versions

Only the latest commit on the default branch is supported.
