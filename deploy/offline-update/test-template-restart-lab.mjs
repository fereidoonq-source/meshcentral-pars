import { generateKeyPairSync, createHash, sign } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const lab = '/home/mesh/offline-session-lab';
const container = 'meshcentral-session-lab';
const web = join(lab, 'web');
const relative = 'views/translations/login2_fa.handlebars';
const target = join(web, relative);
const original = readFileSync(target, 'utf8');
if (!original.includes('<html lang="fa"') || original.includes('offline-template-test')) throw Error('Unexpected base template.');
const dir = mkdtempSync(join(lab, 'template-restart-test-'));
const state = join(dir, 'state'), bundle = join(dir, 'bundle'), health = join(dir, 'health.sh');
mkdirSync(state, { mode: 0o700 });
mkdirSync(join(bundle, 'views/translations'), { recursive: true });
const preserved = join(dir, 'original.handlebars');
copyFileSync(target, preserved);
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const key = join(dir, 'public.pem');
writeFileSync(key, publicKey.export({ type: 'spki', format: 'pem' }));
const version = join(state, 'release.txt');
writeFileSync(version, '0.1.0\n');
writeFileSync(health, `#!/bin/bash
set -euo pipefail
docker restart ${container} >/dev/null
for i in {1..25}; do
  if curl -kfSs --max-time 4 'https://localhost:18446/?lang=en' > /dev/null 2>&1 &&
     curl -kfSs --max-time 4 'https://localhost:18446/?lang=fa' 2>/dev/null | grep -q 'data-offline-template-test="healthy"'; then
    exit 0
  fi
  sleep 1
done
echo 'Live web template check failed' >&2
exit 1
`, { mode: 0o700 });
const installer = new URL('./apply-bundle.mjs', import.meta.url).pathname;
const args = [installer, bundle, key, web, state, health, '--apply'];
function prepare(from, to, marker) {
    const bytes = Buffer.from(original.replace('<html lang="fa"', '<html lang="fa" data-offline-template-test="' + marker + '"'));
    const raw = Buffer.from(JSON.stringify({
        schema: 1, kind: 'meshcentral-persian-ui', upstream: '1.3.2',
        from, to, files: [{ path: relative, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }]
    }));
    writeFileSync(join(bundle, relative), bytes);
    writeFileSync(join(bundle, 'manifest.json'), raw);
    writeFileSync(join(bundle, 'manifest.sig'), sign(null, raw, privateKey));
}
try {
    prepare('0.1.0', '0.1.1', 'healthy');
    execFileSync(process.execPath, args, { stdio: 'inherit', timeout: 240000 });
    prepare('0.1.1', '0.1.2', 'unhealthy');
    const failing = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 240000 });
    if (failing.error) throw failing.error;
    assert.notEqual(failing.status, 0);
    assert.match(failing.stderr, /Live web template check failed/);
    assert.doesNotMatch(failing.stderr, /Rollback requires attention/);
    assert.equal(readFileSync(version, 'utf8').trim(), '0.1.1');
    assert.match(readFileSync(target, 'utf8'), /data-offline-template-test="healthy"/);
    const response = execFileSync('curl', ['-kfSs', '--max-time', '8', 'https://localhost:18446/?lang=fa'], { encoding: 'utf8' });
    assert.match(response, /data-offline-template-test="healthy"/);
    console.log('Live template updated, restarted, and rolled back after deliberate failure.');
} finally {
    copyFileSync(preserved, target);
    execFileSync('docker', ['restart', container], { stdio: 'inherit' });
}
