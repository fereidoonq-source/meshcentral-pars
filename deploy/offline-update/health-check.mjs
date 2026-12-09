import { request } from 'node:https';
import { readFileSync } from 'node:fs';

const [origin, caPath, assetPath, expectedText] = process.argv.slice(2);
if (!origin || !caPath || !assetPath || !expectedText) {
    throw new Error('Usage: health-check.mjs ORIGIN CA_FILE ASSET_PATH EXPECTED_TEXT');
}
const base = new URL(origin);
if (base.protocol !== 'https:' || !assetPath.startsWith('/') || assetPath.startsWith('//')) {
    throw new Error('Expected an HTTPS origin and a local asset path.');
}
const ca = readFileSync(caPath);
function get(path) {
    return new Promise((resolve, reject) => {
        const req = request(new URL(path, base), { ca, timeout: 5000 }, res => {
            if (res.statusCode !== 200) {
                res.resume();
                reject(new Error('HTTP ' + res.statusCode + ' for ' + path));
                return;
            }
            let body = '';
            res.setEncoding('utf8');
            res.on('data', chunk => {
                if (body.length + chunk.length > 1024 * 1024) req.destroy(new Error('Response too large'));
                else body += chunk;
            });
            res.on('end', () => resolve(body));
            res.on('error', reject);
        });
        req.on('timeout', () => req.destroy(new Error('Health check timed out')));
        req.on('error', reject);
        req.end();
    });
}

const [english, persian, asset] = await Promise.all([get('/?lang=en'), get('/?lang=fa'), get(assetPath)]);
if (!english.includes('loginpanelform') || !persian.includes('loginpanelform') ||
    !/<html\b[^>]*lang="fa"/i.test(persian) || !asset.includes(expectedText)) {
    throw new Error('Login or expected update asset verification failed.');
}
console.log('English and Persian login pages and update asset verified.');
