import { generateKeyPairSync, createHash, sign } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const lab = process.argv[2];
if (lab !== '/lab') throw new Error('Expected the dedicated lab mount at /lab.');
const scratch = mkdtempSync(join(tmpdir(), 'mesh-offline-live-'));
const web = join(lab, 'web');
const state = mkdtempSync(join(lab, 'update-test-'));
const bundle = join(scratch, 'bundle');
const relative = 'public/styles/offline-update-lab-test.css';
const target = join(web, relative);
const release = join(state, 'release.txt');
const key = join(scratch, 'trusted.pem');
const health = join(scratch, 'health.sh');
const ca = join(lab, 'data/root-cert-public.crt');
const checker = new URL('./health-check.mjs', import.meta.url).pathname;
const installer = new URL('./apply-bundle.mjs', import.meta.url).pathname;
const marker = 'mesh-lab-healthy';
mkdirSync(join(bundle, 'public/styles'), { recursive: true });
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
writeFileSync(key, publicKey.export({ type: 'spki', format: 'pem' }));
writeFileSync(release, '0.1.0\n');
writeFileSync(health, '#!/bin/sh\nexec node ' + checker + ' https://localhost:18443 ' + ca +
    ' /styles/offline-update-lab-test.css ' + marker + '\n', { mode: 0o700 });
function prepare(from, to, css) {
    const bytes = Buffer.from(css);
    const raw = Buffer.from(JSON.stringify({
        schema: 1, kind: 'meshcentral-persian-ui', upstream: '1.3.2', from, to,
        files: [{ path: relative, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }]
    }));
    writeFileSync(join(bundle, relative), bytes);
    writeFileSync(join(bundle, 'manifest.json'), raw);
    writeFileSync(join(bundle, 'manifest.sig'), sign(null, raw, privateKey));
}
const args = [installer, bundle, key, web, state, health, '--apply'];
prepare('0.1.0', '0.1.1', '/* ' + marker + ' */');
execFileSync(process.execPath, args, { stdio: 'inherit' });
prepare('0.1.1', '0.1.2', '/* deliberate health-check failure */');
const failed = spawnSync(process.execPath, args, { encoding: 'utf8' });
assert.notEqual(failed.status, 0);
assert.match(failed.stderr, /Login or expected update asset verification failed/);
assert.equal(readFileSync(release, 'utf8').trim(), '0.1.1');
assert.match(readFileSync(target, 'utf8'), new RegExp(marker));
execFileSync(health, [], { stdio: 'inherit' });
console.log('Live HTTPS health-check and rollback passed.');
