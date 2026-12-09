import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2];
if (!root || JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version !== '1.3.2') {
    throw new Error('Expected MeshCentral 1.3.2.');
}

function once(text, pattern, replacement = '') {
    if ([...text.matchAll(pattern)].length !== 1) throw new Error('Unexpected upstream source: ' + pattern);
    return text.replace(pattern, replacement);
}

const corePath = join(root, 'meshcentral.js');
const userPath = join(root, 'meshuser.js');
let core = readFileSync(corePath, 'utf8');
let user = readFileSync(userPath, 'utf8');

core = once(core, /^            \} else if \(childProcess\.xrestart == 3\) \{[\s\S]*?(?=^            \} else \{)/gm);
core = once(core, /^    obj\.getLatestServerVersion = function[\s\S]*?^    obj\.performServerUpdate = function[^\n]*\n[\s\S]*?^    \};\r?\n/gm);
core = once(core, /^        if \(\(obj\.serverSelfWriteAllowed == true\) && \(typeof obj\.args\.selfupdate == 'string'\)\) \{[\s\S]*?^        \}\r?\n/gm);
core = once(core, /^        \/\/ Check for self-update that targets a specific version[\s\S]*?(?=^    \};)/gm, '        checkAutobackup();\n');

for (const handler of ['serverCommandServerUpdate', 'serverCommandServerVersion', 'serverUserCommandServerUpdate', 'serverUserCommandUpdateCheck']) {
    user = once(user, new RegExp('^        [^\\r\\n]+\\b' + handler + '\\b[^\\r\\n]*\\r?\\n', 'gm'));
    user = once(user, new RegExp('^    function ' + handler + '\\([^\\n]*\\n[\\s\\S]*?^    \\}\\r?\\n', 'gm'));
}

for (const [label, text] of [['meshcentral.js', core], ['meshuser.js', user]]) {
    if (/\b(?:performServerUpdate|getLatestServerVersion|getServerTags|getServerVersions|getServerEngines)\b|['"](?:serverversion|serverupdate|updatecheck)['"]/.test(text)) {
        throw new Error('Update path remains in ' + label);
    }
}
writeFileSync(corePath, core);
writeFileSync(userPath, user);
