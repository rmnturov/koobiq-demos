import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { archive, compile, project, readCatalog, root } from './projects.mjs';

const [command, ...args] = process.argv.slice(2);
if (command !== 'build' && command !== 'zip') throw new Error('Expected build or zip');
const { values } = parseArgs({
    args,
    options:
        command === 'build' ? { configuration: { type: 'string', short: 'c', default: 'production' } } : {},
});
if (command === 'build' && !['production', 'development'].includes(values.configuration)) {
    throw new Error('Expected --configuration production or development');
}

const catalog = readCatalog();
const dist = join(root, 'dist');
const downloads = join(dist, 'downloads');

rmSync(command === 'build' ? dist : downloads, { recursive: true, force: true });
mkdirSync(downloads, { recursive: true });

async function build(demo) {
    const app = project(demo);
    if (demo) writeFileSync(join(downloads, demo.slug + '.zip'), archive(app));
    if (command === 'zip') return;
    const output = await compile(app, values.configuration);
    cpSync(output, demo ? join(dist, 'demo', demo.slug) : dist, { recursive: true });
}

if (command === 'build') await build();
const queue = [...catalog];
async function worker() {
    while (queue.length) await build(queue.shift());
}
await Promise.all([worker(), worker()]);
