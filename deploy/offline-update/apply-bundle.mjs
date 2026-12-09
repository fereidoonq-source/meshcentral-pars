import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [bundleArg, keyArg, webArg, stateArg, checkArg, mode] = process.argv.slice(2);
if (![bundleArg, keyArg, webArg, stateArg, checkArg].every(Boolean) || mode !== '--apply') {
    throw new Error('Usage: apply-bundle.mjs BUNDLE TRUSTED_KEY WEB_ROOT STATE_DIR HEALTH_CHECK --apply');
}
const bundle = realpathSync(bundleArg);
const key = realpathSync(keyArg);
const web = realpathSync(webArg);
const state = realpathSync(stateArg);
const check = realpathSync(checkArg);
const release = join(state, 'release.txt');
const lock = join(state, 'install.lock');
const verifier = join(dirname(fileURLToPath(import.meta.url)), 'verify-bundle.mjs');

function atomicCopy(source, destination) {
    const temporary = destination + '.mesh-update-next';
    copyFileSync(source, temporary, 1);
    renameSync(temporary, destination);
}

function safeTarget(relative) {
    const destination = join(web, relative);
    let parent = web;
    for (const component of relative.split('/').slice(0, -1)) {
        parent = join(parent, component);
        if (!existsSync(parent)) mkdirSync(parent);
        if (!lstatSync(parent).isDirectory()) throw new Error('Invalid target directory: ' + parent);
    }
    if (existsSync(destination) && !lstatSync(destination).isFile()) throw new Error('Invalid target: ' + destination);
    return destination;
}

mkdirSync(lock);
const applied = [];
let backup;
try {
    const installed = readFileSync(release, 'utf8').trim();
    execFileSync(process.execPath, [verifier, bundle, key, installed], { stdio: 'inherit' });
    const manifest = JSON.parse(readFileSync(join(bundle, 'manifest.json'), 'utf8'));
    backup = mkdtempSync(join(state, 'backup-'));
    const targets = manifest.files.map(({ path }) => {
        const destination = safeTarget(path);
        const previous = existsSync(destination) ? join(backup, path) : null;
        if (previous) {
            mkdirSync(dirname(previous), { recursive: true });
            copyFileSync(destination, previous);
        }
        return { path, destination, previous };
    });
    writeFileSync(join(backup, 'manifest.json'), JSON.stringify({ from: installed, to: manifest.to, targets }, null, 2));
    for (const target of targets) {
        atomicCopy(join(bundle, target.path), target.destination);
        applied.push(target);
    }
    execFileSync(check, [], { stdio: 'inherit', timeout: 90000 });
    const next = join(backup, 'release-next.txt');
    writeFileSync(next, manifest.to + '\n');
    atomicCopy(next, release);
    console.log(JSON.stringify({ applied: manifest.to, backup }));
} catch (error) {
    const failures = [];
    for (const { destination, previous } of applied.reverse()) {
        try {
            if (previous) atomicCopy(previous, destination);
            else unlinkSync(destination);
        } catch (restoreError) { failures.push(restoreError.message); }
    }
    if (applied.length) {
        try { execFileSync(check, [], { stdio: 'inherit', timeout: 90000 }); }
        catch (checkError) { failures.push(checkError.message); }
    }
    if (failures.length) {
        writeFileSync(join(lock, 'recovery-required'), JSON.stringify({ backup, failures }));
        throw new AggregateError([error, ...failures.map(message => new Error(message))], 'Rollback requires attention: ' + backup);
    }
    throw error;
} finally {
    if (!existsSync(join(lock, 'recovery-required'))) {
        const { rmdirSync } = await import('node:fs');
        rmdirSync(lock);
    }
}
