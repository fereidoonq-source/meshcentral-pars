import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const [key, web, state, health, tokenPath] = process.argv.slice(2);
const socketPath = process.env.MESH_OFFLINE_SOCKET;
if (![key, web, state, health, socketPath || tokenPath].every(Boolean)) throw Error('Expected key, web root, state directory, health check, token file.');
const token = socketPath ? null : Buffer.from(readFileSync(tokenPath, 'utf8').trim());
if (token && token.length < 32) throw Error('Updater token must have at least 32 characters.');
const tools = dirname(fileURLToPath(import.meta.url));
const run = promisify(execFile);
const limit = 90 * 1024 * 1024;
let staged = null;
let busy = false;

function clean() {
    if (staged) {
        clearTimeout(staged.timer);
        rmSync(staged.directory, { recursive: true, force: true });
    }
    staged = null;
}

function authorized(req) {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return false;
    const value = Buffer.from(header.slice(7));
    return value.length === token.length && timingSafeEqual(value, token);
}

const app = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    const reply = (code, body) => {
        res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(body));
    };
    if (!socketPath && req.headers.host !== '127.0.0.1:18444') return reply(400, { error: 'Invalid host.' });
    if (req.method === 'GET' && req.url === '/vazirmatn.woff2') {
        const font = join(web, 'public/fonts/vazirmatn/vazirmatn-33.003.woff2');
        try {
            const bytes = readFileSync(font);
            res.writeHead(200, { 'Content-Type': 'font/woff2' });
            return res.end(bytes);
        } catch { return reply(404, { error: 'Font unavailable.' }); }
    }
    if (req.method === 'GET' && ['/', '/update-client.js', '/update.css'].includes(req.url)) {
        const files = { '/': ['update.html', 'text/html'], '/update-client.js': ['update-client.js', 'text/javascript'], '/update.css': ['update.css', 'text/css'] };
        const [file, type] = files[req.url];
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
        const data = readFileSync(join(tools, file));
        if (!socketPath || file !== 'update.html') return res.end(data);
        return res.end(data.toString('utf8')
            .replace('<body>', '<body data-session-auth="true">')
            .replace(/<label for="token">[\s\S]*?<p id="token-help"[^>]*>[\s\S]*?<\/p>/, '')
            .replace('href="https://127.0.0.1:18445/?lang=fa"', 'href="../?lang=fa"')
            .replace('href="/update.css"', 'href="./update.css"').replace('src="/update-client.js"', 'src="./update-client.js"'));
    }
    if (req.method !== 'POST' || !['/stage', '/apply'].includes(req.url)) return reply(404, { error: 'Not found.' });
    if (!socketPath && !authorized(req)) return reply(401, { error: 'Invalid admin token.' });
    if (req.url === '/apply' && req.headers['x-update-id'] === 'status') {
        return reply(200, {
            version: readFileSync(join(state, 'release.txt'), 'utf8').trim(),
            running: busy || existsSync(join(state, 'install.lock')),
            recoveryRequired: existsSync(join(state, 'install.lock', 'recovery-required'))
        });
    }
    if (busy) return reply(409, { error: 'An update action is already running.' });
    busy = true;
    try {
        if (req.url === '/stage') {
            clean();
            let size = 0;
            const chunks = [];
            for await (const chunk of req) {
                size += chunk.length;
                if (size > limit) throw Error('Package exceeds upload size limit.');
                chunks.push(chunk);
            }
            const archive = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            if (!archive || !Array.isArray(archive.files) || archive.files.length > 200 ||
                typeof archive.manifest !== 'string' || typeof archive.signature !== 'string') throw Error('Invalid package.');
            const directory = mkdtempSync(join(tmpdir(), 'mesh-update-upload-'));
            staged = { directory };
            const seen = new Set();
            writeFileSync(join(directory, 'manifest.json'), Buffer.from(archive.manifest, 'base64'), { flag: 'wx' });
            writeFileSync(join(directory, 'manifest.sig'), Buffer.from(archive.signature, 'base64'), { flag: 'wx' });
            for (const file of archive.files) {
                if (typeof file.path !== 'string' || !/^[a-zA-Z0-9_.\/-]+$/.test(file.path) ||
                    file.path.split('/').some(part => !part || part === '.' || part === '..') ||
                    typeof file.data !== 'string' || seen.has(file.path)) throw Error('Invalid file entry.');
                seen.add(file.path);
                const target = resolve(directory, file.path);
                const relativePath = relative(directory, target);
                if (!relativePath || relativePath.startsWith('..')) throw Error('Invalid file path.');
                mkdirSync(dirname(target), { recursive: true });
                writeFileSync(target, Buffer.from(file.data, 'base64'), { flag: 'wx' });
            }
            const current = readFileSync(join(state, 'release.txt'), 'utf8').trim();
            const { stdout } = await run(process.execPath, [join(tools, 'verify-bundle.mjs'), directory, key, current], { timeout: 20000 });
            staged.id = randomBytes(24).toString('hex');
            staged.timer = setTimeout(clean, 10 * 60000);
            return reply(200, { ...JSON.parse(stdout), id: staged.id });
        }
        if (!staged || req.headers['x-update-id'] !== staged.id) return reply(409, { error: 'Review a valid package first.' });
        clearTimeout(staged.timer);
        const { stdout } = await run(process.execPath, [join(tools, 'apply-bundle.mjs'), staged.directory, key, web, state, health, '--apply'], { timeout: 240000 });
        const outcome = JSON.parse(stdout.trim().split('\n').at(-1));
        clean();
        return reply(200, { applied: outcome.applied });
    } catch (error) {
        const recoveryRequired = /Rollback requires attention/.test(error.stderr || '');
        clean();
        return reply(400, { error: recoveryRequired ? 'Rollback requires administrator attention.' :
            req.url === '/apply' ? 'Update failed. Check the installed version and recovery log.' : 'Package validation failed.' });
    } finally { busy = false; }
});
if (socketPath) {
    process.umask(0o007);
    app.listen(socketPath, () => console.log('Offline updater listening on its private socket'));
    for (const signal of ['SIGTERM', 'SIGINT']) {
        process.on(signal, () => app.close(() => { clean(); process.exit(0); }));
    }
} else {
    app.listen(18444, '127.0.0.1', () => console.log('Offline updater on http://127.0.0.1:18444'));
}
