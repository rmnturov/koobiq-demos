import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { archive, compile, project, readCatalog, root } from './projects.mjs';

const [command, ...args] = process.argv.slice(2);
const catalog = readCatalog();
const dist = join(root, 'dist');
const downloads = join(dist, 'downloads');

if (!command) rmSync(dist, { recursive: true, force: true });
if (command !== 'test') mkdirSync(downloads, { recursive: true });

async function build(demo) {
    const app = project(demo);
    if (command === 'test') {
        if (Object.keys(app.files).some((name) => name.endsWith('.spec.ts'))) {
            await compile(
                app,
                'test',
                args.filter((arg) => arg !== '--watch=false'),
            );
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
