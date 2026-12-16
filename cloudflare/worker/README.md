# malola-api (Cloudflare Worker)

REST API for MALOLA. Firebase Auth issues the login token; this Worker verifies it and stores
everything in D1 (SQLite) and KV (files).

```
src/
  index.ts        fetch handler: request id, auth, suspended-account guard, error → JSON
  auth.ts         Firebase token verification, isUserAdmin (single source of admin truth)
  utils.ts        HttpError, error codes, JSON helpers, body-size limit
  validation.ts   input rules: string/number/email helpers, LIMITS, allowlists
  files.ts        upload type/size rules, magic-byte checks, safe serving headers
  secrets.ts      AES-256-GCM sealing of users' AI provider keys
  routes/*.ts     one module per area (users, content, scriptures, features, storage, ai)
migrations/       numbered D1 migrations (applied in order by CI)
test/             node:test suites against an in-memory SQLite copy of the schema
```

## Deploying

One-time, before the first deploy that includes `secrets.ts`:

```bash
cd cloudflare/worker
# 32+ random characters. Keep it safe: if it is lost or changed, every stored AI key
# becomes unreadable and users must re-enter their key.
npx wrangler secret put AI_KEY_ENCRYPTION_SECRET
```

Until the secret is set, saving an AI key returns `503 NOT_CONFIGURED`; everything else works.

CI (`.github/workflows/deploy-cloudflare.yml`) on every push to `main`:
typecheck → `npm run test:worker` → `wrangler d1 migrations apply malola-db --remote` → `wrangler deploy`.

**Schema changes:** add a new file `migrations/000N_description.sql`. Never edit a migration
that has already been applied; it will not run again.

## Error contract

Every error response is JSON:

```json
{ "error": "human-readable message", "code": "MACHINE_CODE", "details": { "field": "bio" } }
```

`details` is present only for some errors. Every response carries an `X-Request-Id` header; 500 bodies
also include `requestId`. Search the Worker logs for that id.

| Status | `code` | When |
|---|---|---|
| 400 | `BAD_REQUEST` | Body missing or not a JSON object; logically invalid request |
| 400 | `VALIDATION_ERROR` | A field broke a rule. `error` names the field, `details.field` too |
| 401 | `UNAUTHORIZED` | No valid Firebase token |
| 403 | `FORBIDDEN` | Valid token, not allowed (not the owner / not an admin) |
| 403 | `ACCOUNT_SUSPENDED` | Suspended account tried to write. Reads, export and self-delete still work |
| 404 | `NOT_FOUND` | Route or record does not exist (also used for drafts the caller can't see) |
| 409 | `CONFLICT` | Client-chosen id already exists |
| 413 | `PAYLOAD_TOO_LARGE` | JSON body > 1 MiB, or upload over the size limit |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Upload type not allowed, or bytes don't match the declared type |
| 429 | `RATE_LIMITED` | Contact / newsletter: more than 5 per minute per IP |
| 500 | `INTERNAL_ERROR` | Unexpected failure; message is never leaked |
| 503 | `NOT_CONFIGURED` | A required secret is missing (`AI_KEY_ENCRYPTION_SECRET`) |

In the app, `cfFetch` throws `CfApiError` (`status`, `code`, `requestId`); `describeApiError()` turns
it into user-facing text.

## Rules

**Authority comes from the server, never the request body.**

- Admin = a verified token email listed in `ADMIN_EMAIL`, or `role = 'admin'` in D1. The profile endpoint
  returns that same decision as `isAdmin`, and the UI reads it (`isAdminProfile`). There is no client-side admin list.
- Profile create and update ignore `role`, `isAdmin`, `isCreator`, `email` and `karmaMeter` from the body.
- Post, comment and report author names come from the stored profile.
- Report snapshots come from the database, not the reporter.

**Karma is granted by rules, never by amounts the client sends.**

- `POST /api/users/:uid/karma` takes `{ action }` only. The rules live in `KARMA_RULES` (`routes/users.ts`).
  `once` rewards are recorded in `karma_awards` and can't be claimed twice.
- Sadhana check-in gives 15 karma, once per user per UTC day. The server picks the date.
- Stats can only be incremented, only for allowlisted names, by bounded amounts (`USER_STAT_RULES`).

**Allowlisted values** (`validation.ts`):

| Field | Allowed values |
|---|---|
| roles | `user`, `moderator`, `admin` |
| statuses | `active`, `suspended` |
| AI providers | `gemini`, `openai`, `claude` |
| chat roles | `user`, `assistant` |
| comment targets | `post`, `blog`, `scripture` |
| report targets | `post`, `comment` |
| contact statuses | `unread`, `read`, `replied`, `archived` |

**Length limits:** see `LIMITS` in `validation.ts`. JSON blobs such as preferences and soulID are capped at 32 KB each.

**Uploads** (`files.ts`):

- Users may upload PNG, JPEG, WebP or GIF up to 5 MiB, into `profile-pictures`, `soul-id-cards` or `user-uploads` only.
- Admins may also upload PDF, EPUB, audio and video up to 24 MiB.
- Declared types are checked against the file's magic bytes. SVG and HTML are never accepted.
- Anything not on the inline-safe list is served as an `application/octet-stream` attachment, always with `nosniff`.

**AI keys** are sealed with AES-256-GCM. The key is derived from `AI_KEY_ENCRYPTION_SECRET` and bound to the
owner's uid. Legacy client-encrypted values are handed back to the browser once, which re-saves them sealed.

## Tests

```bash
npm run test:worker       # from the repo root (Node 22.13+ for node:sqlite)
npm run typecheck:worker
```

Tests load `migrations/*.sql` into in-memory SQLite and call the route handlers directly with an explicit
user, so authorization and SQL run for real. Like D1, the harness rejects `undefined` bind values.
Each security rule has a test that attacks it, plus one that checks legitimate use still works.
