import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2];
if (!root || JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version !== '1.3.2') {
    throw Error('Expected MeshCentral 1.3.2');
}
const file = join(root, 'webserver.js');
let source = readFileSync(file, 'utf8');
const anchor = "                obj.app.get(url + 'terms', handleTermsRequest);";
if (source.split(anchor).length !== 2) throw Error('Unexpected upstream route layout.');
source = source.replace(anchor, anchor + `
                if (process.env.MESH_OFFLINE_SOCKET && process.env.MESH_OFFLINE_ORIGIN) {
                    const { registerOfflineUpdate } = require('./offline-session-gateway.cjs');
                    registerOfflineUpdate(obj.app, url, {
                        getDomain: checkUserIpAddress, users: obj.users,
                        socketPath: process.env.MESH_OFFLINE_SOCKET, origin: process.env.MESH_OFFLINE_ORIGIN
                    });
                }`);
const gateway = readFileSync(new URL('./session-gateway.mjs', import.meta.url), 'utf8')
    .replace("import { request } from 'node:http';", "const { request } = require('node:http');")
    .replace('export function registerOfflineUpdate', 'module.exports.registerOfflineUpdate = function');
writeFileSync(join(root, 'offline-session-gateway.cjs'), gateway);
writeFileSync(file, source);
