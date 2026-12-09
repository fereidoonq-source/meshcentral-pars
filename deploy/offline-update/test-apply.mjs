import { generateKeyPairSync, createHash, sign } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const root = mkdtempSync(join(tmpdir(), 'mesh-update-test-'));
const web = join(root, 'web'), state = join(root, 'state'), bundle = join(root, 'bundle');
const relative = 'public/styles/lab.css';
mkdirSync(join(web, 'public/styles'), { recursive: true });
mkdirSync(join(bundle, 'public/styles'), { recursive: true });
mkdirSync(state);
const target = join(web, relative);
const release = join(state, 'release.txt');
const key = join(root, 'trusted.pem'), health = join(root, 'health.sh');
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
writeFileSync(key, publicKey.export({ type: 'spki', format: 'pem' }));
writeFileSync(target, '/* original */');
writeFileSync(release, '0.1.0\n');
writeFileSync(health, "#!/bin/sh\n! grep -q rejected " + target + "\n", { mode: 0o700 });
function prepare(from, to, css) {
    const payload = Buffer.from(css);
    const manifest = Buffer.from(JSON.stringify({
        schema: 1, kind: 'meshcentral-persian-ui', upstream: '1.3.2', from, to,
        files: [{ path: relative, size: payload.length, sha256: createHash('sha256').update(payload).digest('hex') }]
    }));
    writeFileSync(join(bundle, relative), payload);
    writeFileSync(join(bundle, 'manifest.json'), manifest);
    writeFileSync(join(bundle, 'manifest.sig'), sign(null, manifest, privateKey));
}
const args = [new URL('./apply-bundle.mjs', import.meta.url).pathname, bundle, key, web, state, health, '--apply'];
prepare('0.1.0', '0.1.1', '/* accepted */');
execFileSync(process.execPath, args, { stdio: 'inherit' });
assert.equal(readFileSync(target, 'utf8'), '/* accepted */');
assert.equal(readFileSync(release, 'utf8').trim(), '0.1.1');
prepare('0.1.1', '0.1.2', '/* rejected */');
assert.notEqual(spawnSync(process.execPath, args).status, 0);
assert.equal(readFileSync(target, 'utf8'), '/* accepted */');
assert.equal(readFileSync(release, 'utf8').trim(), '0.1.1');
console.log('Verified signed apply, failed health check, and rollback.');
