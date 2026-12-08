import { parseOptions } from '../args';
import { configFilePath, normalizeBaseUrl, readConfigFile, writeConfigFile } from '../config';
import { CliError, EXIT, usageError } from '../errors';
import { makeClient, resolveRuntime } from '../runtime';
import type { Context } from '../runtime';
import type { MeResponse } from '../types';

export function capabilities(scopes: string[]): Record<string, boolean> {
  const has = (scope: string) => scopes.includes(scope);
  return {
    read_posts: has('posts:read'),
    read_categories: true,
    create_drafts: has('posts:write'),
    edit_drafts: has('posts:write'),
    edit_published_or_scheduled_posts: has('posts:write') && has('posts:publish'),
    create_published_or_scheduled_posts: has('posts:write') && has('posts:publish'),
    publish_schedule_unpublish: has('posts:publish'),
    delete_posts: has('posts:delete'),
    manage_categories: has('categories:write'),
    upload_images: has('media:upload'),
  };
}

export async function setupCommand(ctx: Context, args: string[]): Promise<void> {
  parseOptions(args, {}, false);
  const rawUrl = ctx.globals.url ?? ctx.deps.env.PAWPRESS_URL;
  if (!rawUrl?.trim()) throw usageError('setup requires --url <site>');
  const url = normalizeBaseUrl(rawUrl);
  const path = configFilePath(ctx.deps.env, ctx.deps.homedir);
  const current = await readConfigFile(path);
  const sameSite = current.url && normalizeBaseUrl(current.url) === url;
  // Never carry saved credentials across sites. Explicit env/flag overrides
  // continue to work according to the normal precedence rules.
  await writeConfigFile(path, { url, ...(sameSite && current.token ? { token: current.token } : {}) });
  const result = {
    configured: true, url, config_file: path,
    token_saved: Boolean(sameSite && current.token),
    next: 'Pass your token on stdin to pawpress auth login --json, then run pawpress doctor --json.',
  };
  if (ctx.out.json) ctx.out.jsonDoc(result);
  else {
    ctx.out.line(`Site saved: ${url}`);
    ctx.out.line(result.next);
    ctx.out.note('Environment variables and flags override saved settings.');
  }
}

export async function doctorCommand(ctx: Context, args: string[]): Promise<void> {
  parseOptions(args, {}, false);
  const runtime = await resolveRuntime(ctx);
  const client = await makeClient(ctx);
  let me: MeResponse;
  try {
    me = await client.request<MeResponse>({ method: 'GET', path: '/api/v1/me' });
  } catch (error) {
    if (error instanceof CliError && error.exitCode === EXIT.AUTH) {
      throw new CliError(`${error.message}. Reconnect with a valid dashboard token using pawpress auth login (token on stdin).`, error.exitCode, {
        code: error.code, details: error.details, status: error.status,
      });
    }
    throw error;
  }
  const allowed = capabilities(me.token.scopes);
  const result = {
    ok: true, url: runtime.url, cli_version: ctx.deps.version,
    user: me.user, token: me.token, capabilities: allowed,
  };
  if (ctx.out.json) ctx.out.jsonDoc(result);
  else {
    ctx.out.line(`Connected to ${runtime.url} as ${me.user.email}`);
    ctx.out.line(`Token: ${me.token.name}; expires: ${me.token.expires_at}`);
    ctx.out.line(`Scopes: ${me.token.scopes.join(', ') || '(none)'}`);
    ctx.out.line(`Allowed actions: ${Object.entries(allowed).filter(([, yes]) => yes).map(([name]) => name).join(', ')}`);
  }
}
