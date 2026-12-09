import { createHash, createPublicKey, verify } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [bundle, trustedKey, installedRelease] = process.argv.slice(2);
if (!bundle || !trustedKey || !installedRelease) {
    throw new Error('Usage: node verify-bundle.mjs BUNDLE_DIRECTORY TRUSTED_PUBLIC_KEY INSTALLED_RELEASE');
}

const root = resolve(bundle);
function regular(path, maxSize) {
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.size > maxSize) throw new Error('Invalid payload file: ' + path);
    return readFileSync(path);
}
if (!lstatSync(root).isDirectory()) throw new Error('Invalid bundle directory.');
const manifestText = regular(join(root, 'manifest.json'), 128 * 1024);
const signature = regular(join(root, 'manifest.sig'), 64);
const key = createPublicKey(regular(resolve(trustedKey), 4096));
if (key.asymmetricKeyType !== 'ed25519' || signature.length !== 64 || !verify(null, manifestText, key, signature)) {
    throw new Error('Invalid package signature.');
}

const manifest = JSON.parse(manifestText);
const releasePattern = /^\d{1,8}\.\d{1,8}\.\d{1,8}$/;
if (manifest.schema !== 1 || manifest.kind !== 'meshcentral-persian-ui' || manifest.upstream !== '1.3.2' ||
    manifest.from !== installedRelease || !releasePattern.test(manifest.from) || !releasePattern.test(manifest.to) ||
    !Array.isArray(manifest.files) || manifest.files.length === 0 || manifest.files.length > 200) {
    throw new Error('Bundle is incompatible with the installed release.');
}
const from = manifest.from.split('.').map(Number);
const to = manifest.to.split('.').map(Number);
const changed = to.findIndex((value, i) => value !== from[i]);
if (changed < 0 || to[changed] < from[changed]) throw new Error('Expected a newer release.');

const allow = /^(?:views\/(?:translations\/)?[a-z0-9_-]+\.handlebars|public\/(?:styles\/[a-z0-9_-]+\.css|scripts\/[a-z0-9_-]+\.js|fonts\/vazirmatn\/(?:[a-z0-9_.-]+\.woff2|OFL\.txt)))$/;
const expected = new Set(['manifest.json', 'manifest.sig']);
let total = 0;
for (const file of manifest.files) {
    if (typeof file.path !== 'string' || !allow.test(file.path) || expected.has(file.path) ||
        !Number.isSafeInteger(file.size) || file.size < 0 || file.size > 4 * 1024 * 1024 ||
        typeof file.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(file.sha256)) {
        throw new Error('Invalid file entry.');
    }
    expected.add(file.path);
    total += file.size;
    if (total > 64 * 1024 * 1024) throw new Error('Bundle exceeds size limit.');
}

const actual = new Set();
function scan(directory, prefix = '') {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const path = prefix + entry.name;
        if (entry.isDirectory()) {
            if (![...expected].some(file => file.startsWith(path + '/'))) throw new Error('Unexpected directory: ' + path);
            scan(join(directory, entry.name), path + '/');
        } else {
            if (!entry.isFile() || !expected.has(path)) throw new Error('Unexpected bundle entry: ' + path);
            actual.add(path);
        }
    }
}
scan(root);
if (actual.size !== expected.size) throw new Error('Package is missing files.');
for (const file of manifest.files) {
    const data = regular(join(root, file.path), file.size);
    if (data.length !== file.size || createHash('sha256').update(data).digest('hex') !== file.sha256) {
        throw new Error('Payload hash mismatch: ' + file.path);
    }
}
console.log(JSON.stringify({ valid: true, upstream: manifest.upstream, from: manifest.from, to: manifest.to, files: manifest.files.length }));
