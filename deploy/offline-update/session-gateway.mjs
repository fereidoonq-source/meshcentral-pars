import { request } from 'node:http';

const routes = new Map([
    ['GET /', '/'],
    ['GET /update-client.js', '/update-client.js'],
    ['GET /update.css', '/update.css'],
    ['GET /vazirmatn.woff2', '/vazirmatn.woff2'],
    ['POST /stage', '/stage'],
    ['POST /apply', '/apply']
]);

export function registerOfflineUpdate(app, domainPath, { getDomain, users, socketPath, origin }) {
    const prefix = domainPath + 'offline-update';
    for (const [route, destination] of routes) {
        const [method, suffix] = route.split(' ');
        app[method.toLowerCase()](prefix + suffix, (req, res) => {
            const domain = getDomain(req, res);
            if (!domain) return;
            const session = req.session;
            const user = session?.userid && users[session.userid];
            if (!user || session.loginToken != null || user.siteadmin !== 0xFFFFFFFF ||
                session.userid.split('/')[1] !== domain.id) {
                res.sendStatus(403);
                return;
            }
            if (method === 'POST' && (req.headers.origin !== origin || req.headers['x-mesh-offline-update'] !== '1')) {
                res.sendStatus(403);
                return;
            }
            const headers = {};
            for (const name of ['content-length', 'content-type', 'x-update-id']) {
                if (typeof req.headers[name] === 'string') headers[name] = req.headers[name];
            }
            const upstream = request({ socketPath, path: destination, method, headers, timeout: 270000 }, response => {
                res.writeHead(response.statusCode, response.headers);
                response.pipe(res);
            });
            upstream.on('error', () => {
                if (res.headersSent) res.destroy();
                else res.status(502).json({ error: 'سرویس به‌روزرسانی در دسترس نیست.' });
            });
            upstream.on('timeout', () => upstream.destroy());
            req.on('aborted', () => upstream.destroy());
            req.pipe(upstream);
        });
    }
}
