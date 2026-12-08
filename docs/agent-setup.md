# Connect your agent to PawPress

You can ask Hermes or another agent to install the CLI, connect a token, and manage your blog from chat. You do not need to clone the app or run installation commands yourself if your agent has terminal access.

## What to send your agent

First send this message, replacing the site URL:

> Set up PawPress for https://YOUR-SITE.example. Read https://github.com/seanrh34/PawPress/blob/master/public/cli/SKILL.md and follow its installation and setup instructions. Keep the skill available for future conversations. Tell me when you are ready for an API token.

After deploying this version of PawPress, you can use your own site's shorter link instead:

> Install and configure PawPress using https://YOUR-SITE.example/cli/SKILL.md. Tell me when you are ready for a token.

Then:

1. Open your site's **Admin → API Tokens** (`/admin/tokens`).
2. Create a named token, choose its permissions and expiry, and copy it.
3. Send it to your agent, for example: “Use this token for PawPress: `pp_…`”. Sending credentials through chat is your choice; use a private conversation. The chat service and agent/model processing may retain the message. The CLI saves credentials locally and does not repeat the token in its output.
4. Your agent connects and reports what it can do. Start giving it tasks.

Examples:

- “Write an article about our new product in the news category and save it as a draft.”
- “Find the draft about adoption and shorten the introduction.”
- “Upload this cover image and use it on that draft.”
- “Publish that post now.” (Requires publishing permission.)
- “Schedule it for January 10 at 9 am Singapore time.” (Requires publishing permission; supply the intended year when needed.)

For drafts and images, select `posts:read`, `posts:write`, `media:upload`. Add `posts:publish` to publish, schedule, unpublish, or edit live/scheduled posts. `posts:delete` allows deleting posts; `categories:write` allows creating/editing/deleting categories. Permissions apply across the site. Tokens never grant user or token management.

## One-time Hermes requirements

This does not require a PawPress-specific Hermes plugin or MCP server. Hermes uses its terminal and the installed skill.

- Connect the Telegram/Discord gateway and authorize your own account with pairing or the platform user allowlist (`TELEGRAM_ALLOWED_USERS` / `DISCORD_ALLOWED_USERS`).
- In `hermes tools`, ensure terminal execution and file tools are enabled for the messaging platform you use, along with a way to retrieve the instructions. Global disabled toolsets can override platform settings.
- Make Node.js 20+ and npm available in Hermes's actual execution environment. The source fallback also needs git. The setup agent can install prerequisites if your host policy permits it; otherwise the host owner must do this once.
- Allow outbound HTTPS to GitHub (including raw content and release downloads), npm for source builds, and your PawPress site. A private source repo also requires separate GitHub access; a PawPress token does not grant that access.
- Persist the CLI installation, saved config and working files. The default install is `~/.local/share/pawpress`; credentials default to `~/.config/pawpress/config.json`. If `XDG_CONFIG_HOME` is set, use that config location instead.

For **local/SSH execution**, these paths belong to the machine/user actually running commands. For **Docker or disposable sandboxes**, install inside the execution environment and persist/mount those directories, or choose a persistent prefix and config directory. Host-only installs are not automatically visible inside containers. Recreating a sandbox must not silently discard the login.

Hermes can install the skill directly:

```sh
hermes skills install https://YOUR-SITE.example/cli/SKILL.md
```

Follow Hermes's normal skill scanning and permission prompts. Do not disable its permission system for this integration. Exact available settings depend on your Hermes version and terminal backend; see the official [skills](https://hermesagent.com/docs/user-guide/features/skills), [configuration](https://hermesagent.com/docs/user-guide/configuration), and [messaging](https://hermesagent.com/docs/user-guide/messaging) guides.

## What installation does

The agent downloads `scripts/install-cli.mjs` from GitHub and runs it with Node.js. It prefers the latest stable `cli-v*` GitHub release, verifies the archive against the release's SHA-256 checksum, and installs the built package without sudo. Checksums detect download corruption; they do not replace trusting the repository/release publisher.

Until a stable CLI release exists, the installer clones the default branch and builds only the CLI. It does not build or run the PawPress web application. You can explicitly install from a checkout:

```sh
git clone https://github.com/seanrh34/PawPress.git
cd PawPress
node scripts/install-cli.mjs --source .
```

Optional installer flags:

```sh
node scripts/install-cli.mjs --version 0.2.0             # an existing published release
node scripts/install-cli.mjs --prefix /persistent/pawpress
```

The installer prints the executable's absolute path. It works without a PATH change:

```sh
node "$HOME/.local/share/pawpress/node_modules/pawpress-cli/dist/index.js" --help
```

For the short command on POSIX, add this directory to your execution environment's PATH:

```sh
export PATH="$HOME/.local/share/pawpress/bin:$PATH"
```

Save that PATH setting in the environment used by the gateway/terminal, or have the agent keep using the absolute executable path. A one-command export may not survive a new session. On Windows, use the printed Node entry point or npm's command shim in the install prefix.

The installer does not request a site token. The agent next runs:

```sh
pawpress setup --url https://YOUR-SITE.example --json
# After receiving the token, pass it through stdin to:
pawpress auth login --json
pawpress doctor --json
```

`auth login` reads stdin until EOF, validates access and saves the token. If the credential is already in an environment variable, use `printf '%s' "$PAWPRESS_TOKEN" | pawpress auth login --json`. No gateway restart is required for saved CLI credentials. `doctor` makes a read-only connection check and reports effective capabilities and expiry; it does not create a test post.

## Replacement tokens and common problems

- **Expired or revoked token:** create a replacement in the dashboard and send it to the agent. Ask it to reconnect using `auth login`. Revoking the old token immediately blocks subsequent API requests; it does not undo earlier edits. Tokens expire within 90 days and do not refresh themselves.
- **Missing publishing permission:** supply a replacement token with that permission if you want the agent to publish. Changing the agent's instructions cannot expand token permissions.
- **Wrong site/token after reconnecting:** flags and `PAWPRESS_URL`/`PAWPRESS_TOKEN` override saved config. Remove stale overrides. `setup` clears a saved token when switching sites. For multiple sites, use a separate `XDG_CONFIG_HOME` per site on every command.
- **CLI disappears after restart:** persist the installation and use the absolute entry point or fix the gateway's PATH.
- **Login disappears after restart:** persist the config directory in the same backend that runs commands.
- **GitHub API blocked/rate limited:** clone the repo and use `--source .`; check source access rather than repeatedly retrying.
- **401 for every token:** the site owner should check `PAWPRESS_TOKEN_SECRET` (at least 32 bytes) and server Supabase configuration. The agent needs only its personal access token, never these server secrets.
- **Preview deployment redirects/sign-in page:** use the deployment's protection bypass through `PAWPRESS_HEADERS`, as described in [the CLI guide](cli.md#preview-deployments-behind-vercel-authentication).
- **Another editor holds a lock:** have the agent wait or coordinate with that editor; it cannot take over the lock.

`pawpress auth logout` removes the locally saved token. To revoke access, use the dashboard. Environment-provided tokens must also be removed separately.

## For maintainers: releasing the CLI

The GitHub installer and skill links work after these files are pushed to the repository's `master` branch. The site-hosted skill works after deploying the updated app. Until then, test from the working checkout with `--source .`.

To publish a built release, update `cli/package.json`, its lockfile, and `cli/src/deps.ts` to the same version, then push a matching tag such as `cli-v0.2.0`. The **Release PawPress CLI** workflow typechecks, tests, builds and packs the CLI, then uploads the `.tgz` and `SHA256SUMS` to a GitHub release. GitHub Actions must be enabled and allow the workflow to write repository contents. No npm publishing credentials are needed. A manual workflow dispatch can publish an existing matching tag.

Validate before release:

```sh
cd cli
npm ci
npm run typecheck
npm test
npm run build
cd ..
node --test scripts/install-cli.test.mjs
```

No release or deployment happens merely by changing files locally.
