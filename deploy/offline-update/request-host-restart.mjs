import { connect } from 'node:net';

const socket = process.env.MESH_OFFLINE_RESTART_SOCKET;
if (!socket || !socket.startsWith('/')) throw Error('A private host restart socket is required.');
const reply = await new Promise((resolve, reject) => {
    let output = '';
    const connection = connect(socket, () => connection.write('restart-and-check\n'));
    connection.setEncoding('utf8');
    connection.setTimeout(80000, () => connection.destroy(Error('Restart check timed out.')));
    connection.on('data', chunk => {
        output += chunk;
        if (output.length > 1024) connection.destroy(Error('Unexpected restart response.'));
    });
    connection.on('end', () => resolve(output.trim()));
    connection.on('error', reject);
});
if (reply !== 'OK') throw Error('The host restart or health check failed.');
console.log('MeshCentral restart and health check passed.');
