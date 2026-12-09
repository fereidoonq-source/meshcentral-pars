import { generateKeyPairSync, createHash, randomBytes, sign } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const lab = process.argv[2];
if (lab !== '/lab') throw new Error('Expected the dedicated lab mount.');
const state = join(lab, 'updater-preview');
mkdirSync(state, { mode: 0o700 });
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
writeFileSync(join(state, 'trusted.pem'), publicKey.export({ type: 'spki', format: 'pem' }));
writeFileSync(join(state, 'token'), randomBytes(32).toString('hex') + '\n', { mode: 0o600 });
writeFileSync(join(state, 'release.txt'), '0.1.0\n');
const path = 'public/styles/offline-update-preview.css';
const payload = Buffer.from('/* offline-update-preview-installed */\n');
const manifest = Buffer.from(JSON.stringify({
    schema: 1, kind: 'meshcentral-persian-ui', upstream: '1.3.2',
    from: '0.1.0', to: '0.1.1',
    files: [{ path, size: payload.length, sha256: createHash('sha256').update(payload).digest('hex') }]
}));
writeFileSync(join(state, 'preview-0.1.1.meshupdate'), JSON.stringify({
    manifest: manifest.toString('base64'),
    signature: sign(null, manifest, privateKey).toString('base64'),
    files: [{ path, data: payload.toString('base64') }]
}));
writeFileSync(join(state, 'health.sh'), '#!/bin/sh\nexec node /tools/health-check.mjs https://localhost:18443 /lab/data/root-cert-public.crt /styles/offline-update-preview.css offline-update-preview-installed\n', { mode: 0o700 });

for (const [view, label] of [['default3.handlebars', 'Offline update from file'], ['translations/default3_fa.handlebars', 'به‌روزرسانی آفلاین از فایل']]) {
    const file = join(lab, 'web/views', view);
    const template = readFileSync(file, 'utf8');
    const marker = '<div id="p2ServerActions">';
    if (template.split(marker).length !== 2) throw Error('Missing Server Actions in ' + view);
    writeFileSync(file, template.replace(marker, marker + '\n                        <p><a href="http://127.0.0.1:18444/" target="_blank" rel="noopener noreferrer">' + label + '</a></p>'));
}
console.log('Lab preview provisioned.');
