import { createHash, createPrivateKey, sign } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [payloadDir, keyFile, from, to, destination] = process.argv.slice(2);
if (![payloadDir, keyFile, from, to, destination].every(Boolean)) {
    throw Error('Usage: sign-bundle.mjs PAYLOAD_DIR PRIVATE_KEY FROM TO OUTPUT.meshupdate');
}
if (!destination.endsWith('.meshupdate') || existsSync(destination)) throw Error('Choose a new .meshupdate output.');
const semver = /^\d{1,8}\.\d{1,8}\.\d{1,8}$/;
if (!semver.test(from) || !semver.test(to)) throw Error('Expected three-part release numbers.');
const parts = from.split('.').map(Number), next = to.split('.').map(Number);
const firstDifference = next.findIndex((value, i) => value !== parts[i]);
if (firstDifference < 0 || next[firstDifference] <= parts[firstDifference]) throw Error('Expected a newer release.');
const root = resolve(payloadDir);
const allow = /^(?:views\/(?:translations\/)?[a-z0-9_-]+\.handlebars|public\/(?:styles\/[a-z0-9_-]+\.css|scripts\/[a-z0-9_-]+\.js|fonts\/vazirmatn\/(?:[a-z0-9_.-]+\.woff2|OFL\.txt)))$/;
if (!lstatSync(root).isDirectory()) throw Error('Expected a payload directory.');
const files = [];
let total = 0;
function collect(directory, prefix = '') {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        const path = prefix + entry.name;
        const full = join(directory, entry.name);
        if (entry.isDirectory()) {
            if (!['views', 'views/translations', 'public', 'public/styles', 'public/scripts', 'public/fonts', 'public/fonts/vazirmatn'].includes(path)) {
                throw Error('Unsupported directory: ' + path);
            }
            collect(full, path + '/');
            continue;
        }
        if (!entry.isFile() || !allow.test(path) || files.length >= 200) throw Error('Unsupported entry: ' + path);
        const size = lstatSync(full).size;
        total += size;
        if (size > 4 * 1024 * 1024 || total > 64 * 1024 * 1024) throw Error('Payload too large.');
        const bytes = readFileSync(full);
        if (bytes.length !== size) throw Error('Payload changed while signing.');
        files.push({ path, size, sha256: createHash('sha256').update(bytes).digest('hex'), data: bytes.toString('base64') });
    }
}
collect(root);
if (!files.length) throw Error('Empty payload.');
const key = createPrivateKey(readFileSync(keyFile === '-' ? 0 : keyFile));
if (key.asymmetricKeyType !== 'ed25519') throw Error('Expected an Ed25519 signing key.');
const manifest = Buffer.from(JSON.stringify({
    schema: 1, kind: 'meshcentral-persian-ui', upstream: '1.3.2',
    from, to, files: files.map(({ data, ...metadata }) => metadata)
}));
writeFileSync(destination, JSON.stringify({
    manifest: manifest.toString('base64'),
    signature: sign(null, manifest, key).toString('base64'),
    files: files.map(({ path, data }) => ({ path, data }))
}), { flag: 'wx' });
console.log(JSON.stringify({ from, to, files: files.length, output: resolve(destination) }));
