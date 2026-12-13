# Security Policy

## Supported Versions

Security fixes are released for the latest major version.

| Version | Supported          |
| ------- | ------------------ |
| 1.x     | :white_check_mark: |
| < 1.0   | :x:                |

## Reporting a Vulnerability

Please **do not open a public GitHub issue** for security problems.

Report it privately through GitHub: open the repository's **Security** tab and click
**Report a vulnerability**. If you cannot use GitHub, email **CivilForYou (at) yahoo.com**.

Please include the affected version, a description of the issue and steps to reproduce it.
We will acknowledge your report within 48 hours and keep you updated on the fix and release timeline.

## Security Model

wp-react runs in your users' browsers, so it is designed to limit what an attacker gains from
a bug elsewhere in your app. See [Security & Production Setup](../README.md#-security--production-setup)
in the README for recommended configuration, in short:

- Prefer an HttpOnly refresh-token cookie (`withCredentials: true`) over storing tokens in
  `localStorage`. Tokens are kept in memory by default.
- The access token is only sent to the WordPress origins you configure.
- WordPress HTML is sanitized with DOMPurify; iframes are restricted to an allowlist and sandboxed.
- Serve WordPress over HTTPS and restrict CORS to your front-end origin.
