import { spawn } from 'node:child_process';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const root = mkdtempSync(join(tmpdir(), 'mesh-update-web-test-'));
const web = join(root, 'web'), state = join(root, 'state');
const health = join(root, 'health.sh'), tokenPath = join(root, 'token'), keyPath = join(root, 'key.pem');
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const token = randomBytes(32).toString('hex');
const name = 'public/styles/lab.css';
mkdirSync(web);
mkdirSync(state);
writeFileSync(join(state, 'release.txt'), '0.1.0\n');
writeFileSync(health, "#!/bin/sh\n! grep -q rejected " + join(web, name) + "\n", { mode: 0o700 });
writeFileSync(tokenPath, token, { mode: 0o600 });
writeFileSync(keyPath, publicKey.export({ format: 'pem', type: 'spki' }));
const rootUrl = 'http://127.0.0.1:18444';
const app = spawn(process.execPath, [new URL('./update-web.mjs', import.meta.url).pathname, keyPath, web, state, health, tokenPath], { stdio: ['ignore', 'pipe', 'inherit'] });
try {
    await new Promise((resolve, reject) => {
        app.once('exit', code => reject(Error('Updater exited: ' + code)));
        app.stdout.on('data', chunk => { if (chunk.toString().includes('Offline updater on')) resolve(); });
    });
    function packageFile(from, to, text) {
        const payload = Buffer.from(text);
        const manifest = Buffer.from(JSON.stringify({ schema: 1, kind: 'meshcentral-persian-ui', upstream: '1.3.2',
            from, to, files: [{ path: name, size: payload.length, sha256: createHash('sha256').update(payload).digest('hex') }] }));
        return JSON.stringify({ manifest: manifest.toString('base64'), signature: sign(null, manifest, privateKey).toString('base64'),
            files: [{ path: name, data: payload.toString('base64') }] });
    }
    const post = (path, body, id, valid = true) => fetch(rootUrl + path, { method: 'POST', body,
        headers: { Authorization: 'Bearer ' + (valid ? token : 'invalid'), ...(id ? { 'X-Update-Id': id } : {}) } });
    const page = await fetch(rootUrl).then(r => r.text());
    assert.match(page, /<dialog id="dialog">/);
    const good = packageFile('0.1.0', '0.1.1', 'accepted');
    assert.equal((await post('/stage', good, null, false)).status, 401);
    assert.equal((await post('/apply')).status, 409);
    const review = await post('/stage', good).then(r => r.json());
    assert.equal(review.to, '0.1.1');
    assert.equal(readFileSync(join(state, 'release.txt'), 'utf8').trim(), '0.1.0');
    assert.equal((await post('/apply', null, review.id).then(r => r.json())).applied, '0.1.1');
    const bad = await post('/stage', packageFile('0.1.1', '0.1.2', 'rejected')).then(r => r.json());
    assert.equal((await post('/apply', null, bad.id)).status, 400);
    assert.equal(readFileSync(join(state, 'release.txt'), 'utf8').trim(), '0.1.1');
    assert.equal(readFileSync(join(web, name), 'utf8'), 'accepted');
    console.log('Modal served; invalid token rejected; preview, apply and rollback passed through HTTP.');
} finally { app.kill(); }
