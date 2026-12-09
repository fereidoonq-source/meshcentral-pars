import { generateKeyPairSync, createHash, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

if (process.argv[2] !== '/lab') throw Error('Expected the separate lab mount.');
const state = '/lab/state';
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
writeFileSync(join(state, 'trusted.pem'), publicKey.export({ type: 'spki', format: 'pem' }));
writeFileSync(join(state, 'release.txt'), '0.1.0\n');
for (const [view, label] of [['default3.handlebars', 'Offline update from file'], ['translations/default3_fa.handlebars', 'به‌روزرسانی از فایل']]) {
    const file = join('/lab/web/views', view);
    const markup = readFileSync(file, 'utf8');
    const marker = '<div id="p2ServerActions">';
    if (markup.split(marker).length !== 2) throw Error('Missing server actions element');
    writeFileSync(file, markup.replace(marker, marker + '\n                        <p id="offlineUpdateEntry" hidden><a href="offline-update/">' + label + '</a></p>')
        .replace('                    userinfo = message.userinfo;', '                    userinfo = message.userinfo;\n                    Q("offlineUpdateEntry").hidden = userinfo.siteadmin !== 0xFFFFFFFF;'));
}
const path = 'public/styles/offline-session-lab.css';
function bundle(from, to, suffix, text) {
    const bytes = Buffer.from(text);
    const manifest = Buffer.from(JSON.stringify({
        schema: 1, kind: 'meshcentral-persian-ui', upstream: '1.3.2',
        from, to, files: [{ path, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }]
    }));
    writeFileSync(join(state, suffix + '.meshupdate'), JSON.stringify({
        manifest: manifest.toString('base64'), signature: sign(null, manifest, privateKey).toString('base64'),
        files: [{ path, data: bytes.toString('base64') }]
    }));
}
bundle('0.1.0', '0.1.1', 'good', '/* offline-session-healthy */');
bundle('0.1.1', '0.1.2', 'bad', '/* deliberate health-check failure */');
writeFileSync(join(state, 'health.sh'), '#!/bin/sh\nexec node /tools/health-check.mjs https://localhost:18446 /lab/data/root-cert-public.crt /styles/offline-session-lab.css offline-session-healthy\n', { mode: 0o700 });
