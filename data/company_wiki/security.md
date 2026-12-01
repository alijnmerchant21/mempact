# Security and compliance

Owner: Jonas Weber, Senior Backend Engineer. Last reviewed October 2026.

## Data location

- Customer data is hosted in AWS eu-central-1 (Frankfurt, Germany).
- Backups are stored in AWS eu-west-1 (Ireland). All data stays in the EU.

## Encryption

- At rest: AES-256.
- In transit: TLS 1.2 or higher.

## Compliance

- SOC 2 Type II report, shared with prospects under NDA.
- An outside firm runs a penetration test once a year.

## Single sign-on

- SAML SSO is available on the Enterprise plan only.
- Supported identity providers: Okta, Microsoft Entra ID, Google Workspace.
- Workspace admins can make SSO mandatory, which turns off password login.
