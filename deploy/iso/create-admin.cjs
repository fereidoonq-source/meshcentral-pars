const { readFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const app = '/opt/meshcentral/meshcentral';
const { hash } = require(app + '/pass.js');
const username = process.argv[2];
const password = readFileSync(0, 'utf8');

function run(args, expected) {
    const output = execFileSync(process.execPath, [app, ...args], { encoding: 'utf8', timeout: 60000 });
    if (!output.includes(expected)) throw new Error('MeshCentral account command did not complete successfully.');
}

function create(hashedPassword) {
    run(['--createaccount', username, '--hashpass', hashedPassword], 'Done.');
    run(['--adminaccount', username], 'Done.');
}

if (process.argv[3] === '--hashed') {
    if (!/^(?:[A-Za-z0-9+/]{171}=,)[A-Za-z0-9+/]{171}=$/.test(password)) {
        throw new Error('Invalid MeshCentral password hash.');
    }
    create(password);
} else {
    hash(password, (error, salt, digest) => {
        if (error) throw error;
        create(salt + ',' + digest);
    }, 0);
}
