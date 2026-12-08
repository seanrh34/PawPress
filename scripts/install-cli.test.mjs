import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile, access, open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const installer = join(root, 'scripts/install-cli.mjs');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
let temp;
let archive;
let version;
let checksum;

// Capture through files so these tests also work in restricted runtimes where
// child-process pipes are unavailable. The installer itself inherits stdio.
async function execFile(command, argv, options = {}) {
  const capture = await mkdtemp(join(tmpdir(), 'pawpress-capture-'));
  const stdoutFile = join(capture, 'stdout');
  const stderrFile = join(capture, 'stderr');
  const out = await open(stdoutFile, 'w');
  const err = await open(stderrFile, 'w');
  try {
    const code = await new Promise((resolve, reject) => {
      const child = spawn(command, argv, { ...options, stdio: ['ignore', out.fd, err.fd] });
      child.on('error', reject);
      child.on('close', resolve);
    });
    const result = { stdout: await readFile(stdoutFile, 'utf8'), stderr: await readFile(stderrFile, 'utf8') };
    if (code !== 0) throw Object.assign(new Error(result.stderr || `exit ${code}`), { ...result, code });
    return result;
  } finally {
    await out.close();
    await err.close();
    await rm(capture, { recursive: true, force: true });
  }
}

before(async () => {
  temp = await mkdtemp(join(tmpdir(), 'pawpress-installer-test-'));
  version = JSON.parse(await readFile(join(root, 'cli/package.json'), 'utf8')).version;
  const packed = JSON.parse((await execFile(npm, ['pack', '--ignore-scripts', '--json', '--pack-destination', temp], { cwd: join(root, 'cli'), encoding: 'utf8' })).stdout);
  archive = join(temp, packed[0].filename);
  checksum = createHash('sha256').update(await readFile(archive)).digest('hex');
});
after(async () => { if (temp) await rm(temp, { recursive: true, force: true }); });

async function invoke(name, mode, extra = []) {
  const prefix = join(temp, name);
  const preload = join(temp, `${name}.mjs`);
  // Mock only HTTP. Package installation and the installed executable are real.
  await writeFile(preload, `
    import { readFile } from 'node:fs/promises';
    const filename = 'pawpress-cli-${version}.tgz';
    const release = { tag_name: 'cli-v${version}', assets: [
      { name: filename, browser_download_url: 'https://download.example/cli.tgz' },
      { name: 'SHA256SUMS', browser_download_url: 'https://download.example/SHA256SUMS' }
    ] };
    globalThis.fetch = async (url) => {
      if (url.includes('/releases/tags/')) return new Response(JSON.stringify(release));
      if (url.includes('/releases?')) return new Response(JSON.stringify([
        { ...release, tag_name: 'app-v99.0.0' },
        { ...release, prerelease: true }, release
      ]));
      if (url.endsWith('/cli.tgz')) return new Response(await readFile(${JSON.stringify(archive)}));
      if (url.endsWith('/SHA256SUMS')) return new Response('${mode === 'mismatch' ? '0'.repeat(64) : checksum}  ' + filename + '\\n');
      throw new Error('Unexpected URL: ' + url);
    };
  `);
  try {
    const result = await execFile(process.execPath, ['--import', preload, installer, '--prefix', prefix, ...extra], {
      cwd: root, encoding: 'utf8', timeout: 60000,
    });
    return { ...result, status: 0, prefix };
  } catch (error) {
    return { stdout: error.stdout, stderr: error.stderr, status: error.code, prefix };
  }
}

test('installs the built release and runs from another directory without a source checkout or runtime dependencies', async () => {
  const result = await invoke('release', 'valid');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /SHA-256 verified/);
  const entry = join(result.prefix, 'node_modules/pawpress-cli/dist/index.js');
  assert.equal((await execFile(process.execPath, [entry, '--version'], { cwd: tmpdir(), encoding: 'utf8' })).stdout.trim(), version);
  const manifest = JSON.parse(await readFile(join(result.prefix, 'node_modules/pawpress-cli/package.json'), 'utf8'));
  assert.equal(manifest.dependencies, undefined);
  const config = join(temp, 'config');
  const setup = await execFile(process.execPath, [entry, 'setup', '--url', 'https://blog.example', '--json'], {
    cwd: tmpdir(), encoding: 'utf8', env: { ...process.env, XDG_CONFIG_HOME: config },
  });
  assert.equal(JSON.parse(setup.stdout).url, 'https://blog.example');
  const draft = join(temp, 'draft.md');
  await writeFile(draft, '---\ntitle: Packaged CLI draft\ncategory: news\nstatus: draft\n---\n\nHello from Markdown.\n');
  const preview = await execFile(process.execPath, [entry, 'posts', 'push', draft, '--dry-run', '--json'], {
    cwd: tmpdir(), env: { ...process.env, XDG_CONFIG_HOME: config },
  });
  const request = JSON.parse(preview.stdout).requests[0];
  assert.equal(request.method, 'POST');
  assert.equal(request.path, '/api/v1/posts');
  assert.equal(request.body.title, 'Packaged CLI draft');
});

test('supports an explicitly pinned release', async () => {
  const result = await invoke('pinned', 'valid', ['--version', version]);
  assert.equal(result.status, 0, result.stderr);
});

test('rejects a modified archive before installing anything', async () => {
  const result = await invoke('bad-checksum', 'mismatch');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /checksum mismatch/);
  await assert.rejects(access(result.prefix));
});

test('rejects invalid versions and unknown arguments', async () => {
  for (const args of [['--version', '../main'], ['--unknown']]) {
    await assert.rejects(execFile(process.execPath, [installer, ...args]), { code: 2 });
  }
});
