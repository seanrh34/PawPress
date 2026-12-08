import { VERSION } from './deps';

const GLOBAL_FLAGS = `
Global flags:
  --url <site>      PawPress site URL (overrides env and config)
  --token <token>   API token (overrides env and config; prefer PAWPRESS_TOKEN)
  --json            Print a single JSON document to stdout
  -h, --help        Show help
  --version         Show version

Environment:
  PAWPRESS_URL, PAWPRESS_TOKEN, PAWPRESS_OUTPUT=json,
  PAWPRESS_HEADERS (newline-separated "Name: value" extra request headers)
`;

const ROOT = `pawpress ${VERSION} - manage a PawPress site over the HTTP API

Usage: pawpress <command> [options]

Commands:
  setup       Save the site URL before connecting a token
  doctor      Check connection, permissions and token expiry
  auth        Login, check status, logout
  posts       List, get, pull, push, create, update, publish, delete posts
  categories  List, create, update, delete categories
  media       Upload media

Run "pawpress <command> --help" for details.
${GLOBAL_FLAGS}`;

const COMMANDS: Record<string, string> = {
  setup: `Usage: pawpress setup --url <site> [--json]

Save the site URL without connecting or changing the site. A saved token is
removed when switching sites. Next, pass a token on stdin to pawpress auth login.
Environment variables and global flags still override saved configuration.`,
  doctor: `Usage: pawpress doctor [--json]

Validate configuration and call GET /api/v1/me to check connectivity,
authentication, effective permissions and expiry. Makes no changes to the site.
Failures use the standard exit codes; an auth error needs a replacement token.`,
  auth: `Usage: pawpress auth <login|status|logout>

  auth login [--url <site>] Read a token from stdin, validate it and save it
  auth status               Show the authenticated user, scopes and expiry
  auth logout               Remove the saved token`,
  'auth login': `Usage: pawpress auth login [--url <site>]

Reads the API token from stdin (never from argv), validates it with GET /api/v1/me
and saves it to the config file. Example:
  echo "$PAWPRESS_TOKEN" | pawpress auth login --url https://blog.example.com`,
  'auth status': `Usage: pawpress auth status

Shows the site URL, user email/role, token id/name, effective scopes and expiry.
The token itself is never printed.`,
  'auth logout': `Usage: pawpress auth logout

Removes the saved token from the config file.`,
  posts: `Usage: pawpress posts <list|get|pull|push|create|update|publish|unpublish|delete|lock|unlock> [options]`,
  'posts list': `Usage: pawpress posts list [options]

  --status draft|scheduled|published|all   Filter by status (default all)
  --category <slug>              Filter by category slug
  --search <q>                   Substring match on title
  --limit <n>                    Page size (1-100, default 20)
  --offset <n>                   Pagination offset (default 0)`,
  'posts get': `Usage: pawpress posts get <id|slug> [options]

  --format markdown|lexical|html   Content format (default markdown)
  -o, --output <file>              Write the content to a file

Prints the edit lock (who is editing), when present.`,
  'posts pull': `Usage: pawpress posts pull <id|slug> [-o <file.md>] [--lock-ttl <s>] [--no-lock]

Writes the post as Markdown with YAML front matter (id, title, slug, category,
excerpt, featured_image, status, updated_at) and acquires an edit lock by
default, recording lock_session and lock_expires_at in the front matter.

  --lock-ttl <seconds>   Agent lease length (60-3600, default 900)
  --no-lock              Do not acquire an edit lock

If a human or another agent is editing, exits 5 with "not editing: <message>"
naming them and writes nothing. On a site without the post_edit_locks migration
it prints a note and continues relying on updated_at conflict detection.`,
  'posts push': `Usage: pawpress posts push <file.md> [options]

Creates a post when the front matter has no id, otherwise updates it.
  --publish      Publish the post now
  --at <ISO>     Schedule the post for an ISO-8601 time with an explicit offset
                 or Z (e.g. 2026-10-20T09:00:00+08:00); cannot be combined with
                 --publish or a non-scheduled front matter status
  --dry-run      Show the request without sending it
  --force        Skip the updated_at concurrency check on update
  --write-back   Rewrite the file with the returned id/updated_at and image URLs
  --keep-lock    Do not release the edit lock after a successful update
  --allow-outside-dir  Allow local images outside the markdown file's directory

When the front matter has lock_session, push sends it (renewing an expired lease
first) and releases it on success unless --keep-lock. A foreign lock exits 5 with
"failed to apply edits: ...". Update sends "status" only when --publish/--at is
given or the front matter has a status field. Without --write-back the local
updated_at becomes stale.

Only relative image paths (e.g. img/x.png, ./x.png) are uploaded; site-relative
(/...) and remote (http/data) references are left untouched. Uploaded files must
be regular (non-symlink) files under the markdown file's directory and at most
4 MB; pass --allow-outside-dir to permit paths that escape that directory.`,
  'posts lock': `Usage: pawpress posts lock <id|slug> [--ttl <seconds>] [--session <uuid>]

Acquires an edit lock (or renews your own with --session). Prints the session id
and expiry; --json returns the lock object. A foreign lock exits 5 with
"not editing: <message>". Locking needs the post_edit_locks migration; without
it the command notes that and exits 0.

  --ttl <seconds>     Lease length (60-3600, default 900)
  --session <uuid>    Renew this existing session instead of starting a new one`,
  'posts unlock': `Usage: pawpress posts unlock <id> --session <uuid>

Releases the lock held by --session (no-op if it is not yours).`,
  'posts create': `Usage: pawpress posts create --title T --category C [--slug S] [--excerpt E]
                                  (--file f.md | --stdin) [--publish] [--at <ISO>]
                                  [--dry-run] [--allow-outside-dir]

  --publish   Publish now
  --at <ISO>  Schedule for an ISO-8601 time with an explicit offset or Z
              (e.g. 2026-10-20T09:00:00+08:00); cannot be combined with --publish

Only relative image paths (e.g. img/x.png, ./x.png) are uploaded; site-relative
(/...) and remote (http/data) references are left untouched. Uploaded files must
be regular (non-symlink) files under the markdown file's directory and at most
4 MB; pass --allow-outside-dir to permit paths that escape that directory.`,
  'posts update': `Usage: pawpress posts update <id> [options]

  --title T, --slug S, --excerpt E, --category C, --featured-image URL
  --file f.md | --stdin        Replace the content
  --if-updated-at <ts>         Optimistic concurrency check
  --dry-run                    Show the request without sending it
  --allow-outside-dir          Allow local images outside the markdown file's directory

Uploaded images must be regular (non-symlink) files under the markdown file's
directory and at most 4 MB unless --allow-outside-dir is passed.`,
  'posts publish': `Usage: pawpress posts publish <id> [--at <ISO>]

Without --at the post goes live now (a draft or scheduled post is published; an
already published post keeps its date). With --at (an ISO-8601 time with an
explicit offset or Z, in the future) the post is (re)scheduled. Scheduling needs
the posts:publish scope.`,
  'posts unpublish': `Usage: pawpress posts unpublish <id>

Clears published_at, which also cancels a schedule.`,
  'posts delete': `Usage: pawpress posts delete <id> --yes [--dry-run]

Requires --yes (there is no interactive prompt).`,
  categories: `Usage: pawpress categories <list|create|update|delete> [options]`,
  'categories list': `Usage: pawpress categories list`,
  'categories create': `Usage: pawpress categories create --name N --slug S --description D [--dry-run]`,
  'categories update': `Usage: pawpress categories update <id> [--name N] [--slug S] [--description D] [--dry-run]`,
  'categories delete': `Usage: pawpress categories delete <id> --yes [--dry-run]

Requires --yes (there is no interactive prompt).`,
  media: `Usage: pawpress media upload <path>`,
  'media upload': `Usage: pawpress media upload <path>

Uploads an image (png, jpg, jpeg, webp, gif, avif) and prints its URL.
The file must be a regular (non-symlink) file of at most 4 MB.
JSON mode prints the full API response.`,
};

export function helpFor(tokens: string[]): string {
  const [group, sub] = tokens;
  if (group && sub) {
    const command = COMMANDS[`${group} ${sub}`];
    if (command) return `${command}\n${GLOBAL_FLAGS}`;
  }
  if (group && COMMANDS[group]) {
    return `${COMMANDS[group]}\n${GLOBAL_FLAGS}`;
  }
  if (group) return ROOT;
  return ROOT;
}
