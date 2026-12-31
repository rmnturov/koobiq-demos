import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { archive, compile, project, readCatalog, root } from './projects.mjs';
import { testSelection } from './test-selection.mjs';

const [command, ...args] = process.argv.slice(2);
const tests = command === 'test' ? testSelection(args) : undefined;
let tested = false;
const catalog = readCatalog();
const dist = join(root, 'dist');
const downloads = join(dist, 'downloads');

if (!command) rmSync(dist, { recursive: true, force: true });
if (command !== 'test') mkdirSync(downloads, { recursive: true });

async function build(demo) {
    const app = project(demo);
    if (tests) {
        const options = tests.forProject(app);
        if (options) {
            tested = true;
            await compile(app, 'test', options);
        }
        return;
    }
    if (demo) writeFileSync(join(downloads, demo.slug + '.zip'), archive(app));
    if (command === 'zip') return;
    const output = await compile(app);
    cpSync(output, demo ? join(dist, 'demo', demo.slug) : dist, { recursive: true });
}

if (command !== 'zip') await build();
const queue = [...catalog];
async function worker() {
    while (queue.length) await build(queue.shift());
}
await Promise.all([worker(), worker()]);
if (tests?.include.length && !tested) {
    throw new Error('No tests found matching: ' + tests.include.join(', '));
}
