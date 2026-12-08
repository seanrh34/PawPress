---
name: pawpress
description: Install and configure the PawPress CLI, then create, edit, publish, schedule, and manage blog content within the connected token's permissions.
---

# PawPress

Use the CLI for the user's PawPress site. You can complete installation before receiving a token.
The repository is https://github.com/seanrh34/PawPress.

## Install and prepare

1. Establish the site URL. If this document was fetched from a PawPress site's `/cli/SKILL.md`, use that URL's origin. If it came from GitHub, use the site URL supplied by the user; ask for it if missing. GitHub is the software source, not the publishing destination.
2. Check `node --version` and `npm --version` in your actual terminal backend. Node.js 20+ is required. Use the environment's supported Node installer if needed and permitted; if installation is blocked, report the specific missing permission. Docker/SSH commands must install on the execution machine, not just the Hermes gateway host.
3. Download and run the installer (or use your HTTP tool to save the same script):

   ```sh
   curl -fL https://raw.githubusercontent.com/seanrh34/PawPress/master/scripts/install-cli.mjs -o /tmp/pawpress-install.mjs
   node /tmp/pawpress-install.mjs
   ```

   The installer prefers a stable GitHub release, checks its SHA-256, and installs without sudo under `~/.local/share/pawpress`. Until a release exists it uses git and npm to build the default branch. `--version 0.2.0` pins a published release; `--prefix /persistent/path/pawpress` selects another location. It never needs the site token. If GitHub's API is blocked or rate limited, clone the repo and run `node scripts/install-cli.mjs --source .`. Do not retry failed installation indefinitely.
4. Use the entry point printed by the installer. By default:

   ```sh
   node "$HOME/.local/share/pawpress/node_modules/pawpress-cli/dist/index.js" --version
   ```

   On POSIX, adding `~/.local/share/pawpress/bin` to PATH gives the short command `pawpress`. The examples below use that short command; substitute `node "/absolute/path/to/dist/index.js"` if PATH is unavailable. Do not rely on shell aliases surviving across commands.
5. Run `pawpress setup --url https://USER-SITE --json`. It saves the URL without making a site request. Repeating setup for the same site keeps its token; switching sites removes the previously saved token. This CLI stores one site per config directory. For multiple sites use a separate `XDG_CONFIG_HOME` per site on every invocation.
6. Keep these instructions available across conversations. In Hermes, install this skill from its source URL using the available skill installation tool, or `hermes skills install <URL>` on the Hermes host, if it is not already installed; follow its normal scanning/approval flow. Record only non-secret site and executable paths if needed. For sandboxes, persist the install directory, config directory, and Markdown workspace.
7. If no token was supplied, tell the user installation is ready and ask them to create a token at `https://USER-SITE/admin/tokens` and send it. Do not invent credentials or create tokens on their behalf.

## Connect a token

A user may supply the token through Telegram, Discord, or another channel at their discretion.
Pass its exact value to `pawpress auth login --json` through your execution tool's stdin, or a shell's stdin mechanism with tracing disabled. Do not pass it as `--token`, echo it in a reply, save it in a skill/memory document, or commit it. If it is already in an environment variable:

```sh
printf '%s' "$PAWPRESS_TOKEN" | pawpress auth login --json
pawpress doctor --json
```

Login validates the token and saves it in `$XDG_CONFIG_HOME/pawpress/config.json`, defaulting to `~/.config/pawpress/config.json`, with mode 0600. It works immediately without a Hermes restart. Flags and `PAWPRESS_URL`/`PAWPRESS_TOKEN` override saved config; remove stale overrides if the wrong site/token is used. On invalid or revoked credentials, stop and request a replacement; reconnect with `auth login`. Dashboard revocation blocks subsequent API requests. `auth logout` removes only the saved token; it does not revoke it or clear environment variables.

Read `doctor.capabilities` before acting. Report the allowed actions and expiry, never the credential. All tokens can read categories; other actions require the reported scopes. Draft writes need `posts:write`; creating/editing published or scheduled content also needs `posts:publish`. Publishing, scheduling and unpublishing need `posts:publish`; deleting posts needs `posts:delete`; changing categories needs `categories:write`; uploading images needs `media:upload`. Tokens cannot manage users or other tokens. Permissions apply site-wide, not just to the agent's own posts. A permission grants technical access; the user's request determines what work to perform.

## Work with content

Use `--json`, parse stdout, and check exit codes. Successful commands emit one JSON document; failures emit JSON on stderr and leave stdout empty. Use `--help` for command-specific options. `doctor` only checks the connection; it does not post test content.

Start with `pawpress categories list --json` and choose an existing category matching the task. List posts with `pawpress posts list --search "topic" --json`. Respect pagination (`--limit` up to 100 and `--offset`) before assuming no matching post exists.

Create a UTF-8 Markdown file:

```markdown
---
title: A useful title
slug: a-useful-title
category: EXISTING-CATEGORY-SLUG
excerpt: A short summary.
status: draft
---

The post body goes here.
```

Then:

```sh
pawpress posts push new-post.md --dry-run --json
pawpress posts push new-post.md --write-back --json
```

If asked to publish immediately, use `--publish` and the necessary scopes. To schedule, use `--at` with an explicit future ISO-8601 time and timezone, for example `2027-01-10T09:00:00+08:00` (replace with the user's intended future time). Never combine `--publish` and `--at`. Editing live or scheduled posts also needs publish permission.

Edit existing content:

```sh
pawpress posts pull existing-slug -o post.md --json
# Edit body/title/etc. Preserve id, updated_at, lock_session and lock_expires_at.
pawpress posts push post.md --write-back --json
```

Use `posts get` for reading without taking an edit lock. Pull takes a lock when the token can edit; push releases it on success. If abandoning an edit, release your session with `posts unlock <id> --session <lock_session> --json`. Never overwrite someone else's work to bypass a conflict. Re-pull to a new file and merge on `conflict`; on `locked`, report the holder and stop that edit. Do not use `--force` without the user's instruction.

Relative images such as `![Alt text](./images/photo.jpg)` and `featured_image: ./cover.jpg` upload automatically on push when allowed. Use PNG, JPEG, WebP, GIF or AVIF, at most 4 MB each. Keep images within the Markdown file's directory; symlinks are rejected. Remote image URLs remain remote. `--write-back` saves returned identifiers, timestamps and uploaded image URLs for future edits.

Use Markdown headings, lists, links, quotes, fenced code, tables and images. Raw HTML is unsupported. Keep individual paragraphs under 10,000 characters. After a write, report the returned id/slug and draft/scheduled/published status. Only describe a URL as live if the post is published.

Exit codes: 0 success; 1 unexpected/server error; 2 CLI arguments/local setup; 3 invalid token or missing permission; 4 missing resource; 5 edit lock or version/slug conflict; 6 invalid content/upload; 7 network failure. Do not retry auth or validation failures unchanged. On ambiguous write failures, check whether the post was created/updated before retrying.

For advanced commands read https://github.com/seanrh34/PawPress/blob/master/docs/cli.md and the HTTP contract at https://github.com/seanrh34/PawPress/blob/master/docs/cli-api.md.
