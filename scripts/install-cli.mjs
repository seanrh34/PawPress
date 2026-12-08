#!/usr/bin/env node
// Run with Node.js 20+. No dependencies; never reads or requests a PawPress token.
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';

const REPO = 'seanrh34/PawPress';
const args = process.argv.slice(2);
const options = {};
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--help') {
    console.log('Usage: node install-cli.mjs [--version 0.2.0] [--prefix <directory>] [--source <checkout>]\nDefaults to the latest stable cli-v* GitHub release. If none exists, builds the default branch.\nRequires Node.js 20+, npm, and (for source fallback) git. No sudo or API token needed.');
    process.exit(0);
  }
  const key = args[i];
  if (!['--version', '--prefix', '--source'].includes(key) || !args[i + 1] || args[i + 1].startsWith('--')) {
    console.error(`Invalid option: ${key}. Run with --help.`);
    process.exit(2);
  }
  options[key.slice(2)] = args[++i];
}
if (Number(process.versions.node.split('.')[0]) < 20) {
  console.error('PawPress requires Node.js 20 or newer. Install Node.js in the Hermes execution environment first.');
  process.exit(2);
}
if (options.version && !/^\d+\.\d+\.\d+$/.test(options.version)) {
  console.error('--version must be a stable version such as 0.2.0.');
  process.exit(2);
}
const prefix = resolve(options.prefix ?? join(homedir(), '.local', 'share', 'pawpress'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
function run(command, argv, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, argv, { cwd, stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(`${command} failed (exit ${code})`));
      else resolve();
    });
  });
}
async function download(url) {
  const response = await fetch(url, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'pawpress-installer' },
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) throw new Error(`Download failed: HTTP ${response.status} from ${new URL(url).host}. Check network access or use --source <checkout>.`);
  return response;
}
let temp;
try {
  await run(npm, ['--version']);
  temp = await mkdtemp(join(tmpdir(), 'pawpress-install-'));
  let archive;
  let release;
  if (!options.source) {
    if (options.version) {
      release = await (await download(`https://api.github.com/repos/${REPO}/releases/tags/cli-v${options.version}`)).json();
    } else {
      const releases = await (await download(`https://api.github.com/repos/${REPO}/releases?per_page=100`)).json();
      release = releases.find((item) => !item.draft && !item.prerelease && /^cli-v\d+\.\d+\.\d+$/.test(item.tag_name));
    }
  }
  if (release) {
    const version = release.tag_name.replace('cli-v', '');
    const filename = `pawpress-cli-${version}.tgz`;
    const asset = release.assets.find((item) => item.name === filename);
    const checksum = release.assets.find((item) => item.name === 'SHA256SUMS');
    if (!asset || !checksum) throw new Error('Release is missing the CLI archive or SHA256SUMS. Installation stopped.');
    const data = Buffer.from(await (await download(asset.browser_download_url)).arrayBuffer());
    const sums = await (await download(checksum.browser_download_url)).text();
    const expected = sums.split(/\r?\n/).map((line) => line.trim().split(/\s+/)).find(([, name]) => name === filename)?.[0];
    const actual = createHash('sha256').update(data).digest('hex');
    if (!expected || expected !== actual) throw new Error('CLI archive checksum mismatch. Installation stopped.');
    archive = join(temp, filename);
    await writeFile(archive, data);
    console.log(`Installing PawPress CLI ${version} (SHA-256 verified).`);
  } else {
    let checkout = options.source && resolve(options.source);
    if (!checkout) {
      console.log('No stable CLI release yet. Building the default branch from GitHub.');
      checkout = join(temp, 'source');
      const cloneArgs = ['clone', '--depth', '1'];
      if (options.version) cloneArgs.push('--branch', `cli-v${options.version}`);
      await run('git', [...cloneArgs, `https://github.com/${REPO}.git`, checkout]);
    }
    console.log(`Building source: ${checkout}`);
    const cli = join(checkout, 'cli');
    const manifest = JSON.parse(await readFile(join(cli, 'package.json'), 'utf8'));
    if (options.version && manifest.version !== options.version) throw new Error('Source version does not match --version.');
    await run(npm, ['ci', '--ignore-scripts'], cli);
    await run(npm, ['run', 'build'], cli);
    await run(npm, ['pack', '--ignore-scripts', '--pack-destination', temp], cli);
    archive = join(temp, `pawpress-cli-${manifest.version}.tgz`);
  }
  await run(npm, ['install', '--prefix', prefix, '--ignore-scripts', '--no-audit', '--no-fund', archive]);
  const entry = join(prefix, 'node_modules', 'pawpress-cli', 'dist', 'index.js');
  await run(process.execPath, [entry, '--version']);
  console.log(`CLI entry point: ${entry}`);
  console.log(`Run it from any directory: node ${JSON.stringify(entry)} --help`);
  console.log(`Optional PATH directory: ${join(prefix, process.platform === 'win32' ? '' : 'bin')}`);
  console.log('Next: run the CLI with setup --url https://YOUR-SITE --json. No token is needed until auth login.');
} catch (error) {
  console.error(`PawPress installation failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (temp) await rm(temp, { recursive: true, force: true });
}
