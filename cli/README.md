# pawpress-cli

Command-line client for a PawPress site's HTTP API v1. Built for AI agents and humans:
manage posts, categories and media without a browser.

Requires Node.js 20 or newer.

## Install

**Agents and site owners:** start with the [agent setup guide](../docs/agent-setup.md) or
[installable PawPress skill](../public/cli/SKILL.md). Give your agent the site URL and that guide;
it can install and prepare before you send a dashboard-created token.

From a repository checkout:

```sh
node scripts/install-cli.mjs --source .   # run from repository root
```

The installer supports built GitHub releases, source fallback, `--version`, and `--prefix`.
It installs without sudo under `~/.local/share/pawpress` and prints the absolute Node entry point.
On POSIX, add `~/.local/share/pawpress/bin` to PATH to use `pawpress` directly. Persist the install
and config directories if your agent uses containers.

For CLI development only:

```sh
cd cli
npm ci
npm run build
node dist/index.js --help
```

## First connection

```sh
pawpress setup --url https://blog.example.com --json
# Later, after receiving a token (stdin, not a --token argument):
printf '%s' "$PAWPRESS_TOKEN" | pawpress auth login --json
pawpress doctor --json
```

Setup saves the URL without making a request. Switching sites removes the old saved token;
repeating setup for the same site preserves it. Login validates and saves the token. Doctor makes
one read-only authenticated request and reports effective capabilities and token expiry. Missing
or invalid configuration/authentication uses the normal exit codes. Replace expired/revoked
tokens with `auth login`; revoke tokens in the dashboard. Logout only removes the saved credential.

## Configuration

Resolution order (highest first):

1. `--url` / `--token` flags
2. `PAWPRESS_URL` / `PAWPRESS_TOKEN` environment variables
3. the config file

The config file lives at `$XDG_CONFIG_HOME/pawpress/config.json` or, if that is
unset, `~/.config/pawpress/config.json`. It is written with mode `0600` (directory
`0700`) and holds `{ "url", "token" }`.

```sh
echo "$PAWPRESS_TOKEN" | pawpress auth login --url https://blog.example.com
pawpress auth status
pawpress auth logout
```

Extra request headers (for example a Vercel protection-bypass header on preview
deployments) can be supplied through `PAWPRESS_HEADERS`, one `Name: value` per line:

```sh
PAWPRESS_HEADERS=$'x-vercel-protection-bypass: <secret>' pawpress posts list
```

Tokens and header values are never printed; they are redacted from all output.

## Commands

```
pawpress setup --url <site>              # no token or network request needed
pawpress doctor                          # connection and allowed actions
pawpress auth login [--url <site>]        # token read from stdin
pawpress auth status | auth logout

pawpress posts list [--status draft|scheduled|published|all] [--category <slug>] [--search <q>] [--limit N] [--offset N]
pawpress posts get <id|slug> [--format markdown|lexical|html] [-o file]
pawpress posts pull <id|slug> [-o file.md] [--lock-ttl <s>] [--no-lock]
pawpress posts push <file.md> [--publish] [--at <ISO>] [--dry-run] [--force] [--write-back] [--keep-lock]
pawpress posts create --title T --category C [--slug S] [--excerpt E] (--file f.md | --stdin) [--publish] [--at <ISO>] [--dry-run]
pawpress posts update <id> [--title T] [--slug S] [--excerpt E] [--category C] [--featured-image URL] [--file f.md | --stdin] [--if-updated-at ts] [--dry-run]
pawpress posts publish <id> [--at <ISO>] | posts unpublish <id>
pawpress posts delete <id> --yes [--dry-run]
pawpress posts lock <id|slug> [--ttl <s>] [--session <uuid>]
pawpress posts unlock <id> --session <uuid>

pawpress categories list
pawpress categories create --name N --slug S --description D [--dry-run]
pawpress categories update <id> [--name N] [--slug S] [--description D] [--dry-run]
pawpress categories delete <id> --yes [--dry-run]

pawpress media upload <path>
```

Global flags: `--json`, `--url <site>`, `--token <token>`, `-h/--help`, `--version`.
`--json` (or `PAWPRESS_OUTPUT=json`) prints exactly one JSON document to stdout.

Push reads YAML front matter (`id`, `title`, `slug`, `category`, `excerpt`,
`featured_image`, `status`, `publish_at`, `updated_at`, plus the read-only
`lock_session` / `lock_expires_at`) followed by Markdown. Only
**relative** image paths (`img/x.png`, `./x.png`, `../x.png`) are uploaded
automatically and their references rewritten; site-relative (`/...`),
protocol-relative, `data:` and remote URLs are left untouched. The same rule
applies to a local `featured_image`. Updating sends `if_updated_at` from the
front matter unless `--force` is given.

## Edit locks

`posts pull` acquires an edit lock by default and records `lock_session` and
`lock_expires_at` in the front matter. `posts push` sends that session, renewing
the lease first if it expired, and releases the lock on success unless
`--keep-lock` is given. If a human or another agent holds the lock, `pull` exits
5 with `not editing: <message>` naming them, and `push` exits 5 with
`failed to apply edits: <message>` while leaving your file untouched. Use
`posts lock` / `posts unlock` to acquire, renew, or release a lock manually.
Locking requires the `post_edit_locks` migration; without it the CLI notes that
and falls back to `updated_at` conflict detection.

`status` is `draft | scheduled | published`. For `status: scheduled` the front
matter must also carry `publish_at` (an ISO-8601 time with an explicit offset or
`Z`, in the future). `--at <ISO>` on `push`/`create` schedules without editing
the front matter, and `posts publish <id> --at <ISO>` reschedules; both require
the `posts:publish` scope. `--publish` still means "publish now" and cannot be
combined with `--at`.

Ids that the API treats as UUIDs (post `id` in front matter and the positional
ids of `posts update|publish|unpublish|delete` and `categories update|delete`)
are validated locally; a non-UUID name exits `2` before any request.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | success |
| 1 | unexpected / internal error (including HTTP 500 and redirects) |
| 2 | usage error (bad args, missing `--yes`, local file problems) |
| 3 | authentication/authorization (401/403) |
| 4 | not found (404) |
| 5 | conflict (409, e.g. `if_updated_at` mismatch, taken slug, or `locked` — someone else is editing) |
| 6 | validation (400/413/415) |
| 7 | network error (no HTTP response) |
