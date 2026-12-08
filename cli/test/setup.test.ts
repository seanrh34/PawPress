import { describe, expect, it } from 'vitest';
import { configFilePath, readConfigFile, writeConfigFile } from '../src/config';
import { configEnv, makeFetch, makeHarness, makeTempDir, response } from './helpers';

const TOKEN = 'pp_onboarding_test_secret';
const me = (scopes = ['posts:read', 'posts:write', 'media:upload']) => ({
  user: { id: 'u1', email: 'owner@example.com', role: 'admin' },
  token: { id: 't1', name: 'Hermes', scopes, expires_at: '2027-01-01T00:00:00Z' },
});

describe('agent onboarding', () => {
  it('saves a URL without a token or network request, then logs in and reconnects in a fresh process context', async () => {
    const env = configEnv(await makeTempDir());
    const network = makeFetch((url, init) => {
      expect(url).toBe('https://site.example/api/v1/me');
      expect(init?.headers?.Authorization).toBe(`Bearer ${TOKEN}`);
      return response(200, me());
    });
    const setup = makeHarness({ env, fetch: network.fetch });
    expect(await setup.run(['setup', '--url', 'https://site.example/', '--json'])).toBe(0);
    expect(JSON.parse(setup.stdoutText())).toMatchObject({ configured: true, token_saved: false });
    expect(network.calls).toHaveLength(0);
    const login = makeHarness({ env, fetch: network.fetch, stdin: async () => TOKEN });
    expect(await login.run(['auth', 'login', '--json'])).toBe(0);
    const fresh = makeHarness({ env, fetch: network.fetch });
    expect(await fresh.run(['doctor', '--json'])).toBe(0);
    expect(JSON.parse(fresh.stdoutText())).toMatchObject({ ok: true, capabilities: {
      read_posts: true, edit_drafts: true, upload_images: true,
      edit_published_or_scheduled_posts: false, publish_schedule_unpublish: false, delete_posts: false,
    } });
    expect(network.methods()).toEqual(['GET', 'GET']);
    expect(fresh.stdoutText()).not.toContain(TOKEN);
  });

  it('retains a saved token only for the same site', async () => {
    const env = configEnv(await makeTempDir());
    const file = configFilePath(env, '/home/test');
    await writeConfigFile(file, { url: 'https://one.example', token: TOKEN });
    expect(await makeHarness({ env }).run(['setup', '--url', 'https://one.example/'])).toBe(0);
    expect((await readConfigFile(file)).token).toBe(TOKEN);
    expect(await makeHarness({ env }).run(['setup', '--url', 'https://two.example'])).toBe(0);
    expect(await readConfigFile(file)).toEqual({ url: 'https://two.example' });
  });

  it('does not change configuration for an invalid URL', async () => {
    const env = configEnv(await makeTempDir());
    const file = configFilePath(env, '/home/test');
    await writeConfigFile(file, { url: 'https://site.example', token: TOKEN });
    expect(await makeHarness({ env }).run(['setup', '--url', 'http://remote.example'])).toBe(2);
    expect((await readConfigFile(file)).token).toBe(TOKEN);
  });

  it('requires both write and publish to report editing live posts', async () => {
    const env = { ...configEnv(await makeTempDir()), PAWPRESS_URL: 'https://site.example', PAWPRESS_TOKEN: TOKEN };
    for (const scopes of [['posts:publish'], ['posts:write', 'posts:publish']]) {
      const network = makeFetch(() => response(200, me(scopes)));
      const h = makeHarness({ env, fetch: network.fetch });
      expect(await h.run(['doctor', '--json'])).toBe(0);
      expect(JSON.parse(h.stdoutText()).capabilities.edit_published_or_scheduled_posts).toBe(scopes.length === 2);
    }
  });

  it('fails diagnostics for a revoked token without writing stdout or changing stored credentials', async () => {
    const env = configEnv(await makeTempDir());
    const file = configFilePath(env, '/home/test');
    await writeConfigFile(file, { url: 'https://site.example', token: TOKEN });
    const network = makeFetch(() => response(401, { error: { code: 'unauthorized', message: 'Unauthorized' } }));
    const h = makeHarness({ env, fetch: network.fetch });
    expect(await h.run(['doctor', '--json'])).toBe(3);
    expect(h.stdoutText()).toBe('');
    expect(JSON.parse(h.stderrText()).error.code).toBe('unauthorized');
    expect((await readConfigFile(file)).token).toBe(TOKEN);
  });

  it('redacts a rejected token supplied only through stdin and retains the previous working token', async () => {
    const env = configEnv(await makeTempDir());
    const file = configFilePath(env, '/home/test');
    await writeConfigFile(file, { url: 'https://site.example', token: 'previous-secret' });
    const network = makeFetch(() => response(401, { error: { code: 'unauthorized', message: `Rejected ${TOKEN}` } }));
    const h = makeHarness({ env, fetch: network.fetch, stdin: async () => TOKEN });
    expect(await h.run(['auth', 'login', '--json'])).toBe(3);
    expect(h.stderrText()).not.toContain(TOKEN);
    expect((await readConfigFile(file)).token).toBe('previous-secret');
  });
});
