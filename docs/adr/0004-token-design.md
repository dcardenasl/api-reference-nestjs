# ADR 0004: Token design

## Status

Accepted.

## Context

The contract (Annex A.5 and A.6) requires short-lived access tokens, refresh tokens with rotation, and detection of a
refresh token used twice.

## Decision

- Access tokens are JWT signed with HS256 by `@nestjs/jwt`, using `JWT_SECRET` (at least 32 characters). Their lifetime
  is `ACCESS_TOKEN_TTL_SECONDS` (default 900).
- A refresh token is 32 random bytes encoded as base64url. Only its SHA-256 is stored, in `refresh_tokens`, so a
  database leak does not expose usable tokens. Its lifetime is `REFRESH_TOKEN_TTL_SECONDS` (default 604800).
- Each login starts a family (`family_id`). Every refresh revokes the presented token and issues the next one in the
  same family. The token row is read with `FOR UPDATE`, so two concurrent refreshes cannot both succeed.
- Reuse detection: presenting a token that was already rotated revokes its whole family. Logout revokes the family too,
  and is idempotent for an unknown token.
- Passwords are hashed with argon2id. A login for an unknown email verifies against a dummy hash so the response time
  does not reveal whether the account exists.

## Consequences

- A stolen refresh token is usable only until its legitimate owner refreshes, and then both sides are logged out.
- Access tokens cannot be revoked before they expire; the short lifetime bounds the exposure.
- Rotating `JWT_SECRET` invalidates every access token.
