# Public API

Owner: Jonas Weber. Last reviewed November 2026.

## Rate limits

- 600 requests per minute per workspace, with bursts of up to 100 requests.
- Over the limit, the API returns HTTP 429 with a Retry-After header.
- Enterprise customers can ask support for up to 1,500 requests per minute.

## Authentication

- API keys are created per workspace by a workspace admin.
- Keys can be revoked at any time from the workspace settings.
