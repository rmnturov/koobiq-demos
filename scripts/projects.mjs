import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import {
    cpSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    renameSync,
    rmSync,
    statSync,
    symlinkSync,
    utimesSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const registry = join(root, 'catalog/src/demos/catalog.json');
export function readCatalog() {
    const demos = JSON.parse(readFileSync(registry, 'utf8'));
    const seen = new Set();
    for (const { slug } of demos) {
        if (!slugPattern.test(slug) || seen.has(slug)) throw new Error('Invalid or duplicate slug: ' + slug);
        seen.add(slug);
    }
    return demos;
}
// Git ignores every directory named dist, including src/demos/dist.
export const slugPattern = /^(?!dist$)[a-z0-9]+(-[a-z0-9]+)*$/;
const cache = join(root, 'node_modules/.cache/koobiq-demos');
const manifests = ['package.json', 'package-lock.json'];
const ignored = new Set(['node_modules', 'dist']);

function collect(files, dir, prefix = '') {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
        if (ignored.has(item.name) || item.name.startsWith('.')) continue;
        const path = join(dir, item.name);
        const name = prefix + item.name;
        if (item.isDirectory()) collect(files, path, name + '/');
        if (item.isFile()) files[name] = readFileSync(path);
    }
}

// Build and ZIP use the same snapshot. No other demo is on the compiler's input path.
export function project(demo) {
    if (demo && !slugPattern.test(demo.slug)) throw new Error('Invalid slug');
    const dir = demo ? join(root, 'src/demos', demo.slug) : join(root, 'catalog');
    const { demoTemplate } = JSON.parse(readFileSync(join(dir, 'package.json')));
    if (!/^v\d+$/.test(demoTemplate)) throw new Error('Invalid demoTemplate');
    const files = {};
    collect(files, join(root, 'templates', demoTemplate));
    if (demo) {
        const prefix = 'src/demos/example/';
        collect(files, dir, prefix);
        for (const name of manifests) {
            files[name] = files[prefix + name];
            delete files[prefix + name];
        }
        files['src/demos/metadata.json'] = Buffer.from(JSON.stringify(demo, null, 2));
    } else {
        collect(files, dir);
    }
    return { slug: demo?.slug, files };
}

export function archive({ slug, files }) {
    const metadata = 'src/demos/metadata.json';
    const standalone = Buffer.from(
        JSON.stringify({ ...JSON.parse(files[metadata]), standalone: true }, null, 2),
    );
    const entries = Object.entries({ ...files, [metadata]: standalone }).map(([name, data]) => [
        slug + '/' + name,
        data,
    ]);
    return zipSync(Object.fromEntries(entries), { mtime: new Date(2000, 0, 1) });
}

export function run(command, args, cwd) {
    return new Promise((resolve, reject) => {
        const child = spawn(command, args, {
            cwd,
            stdio: 'inherit',
            env: { ...process.env, NG_CLI_ANALYTICS: 'false', NG_BUILD_MAX_WORKERS: '2' },
        });
        child.on('error', reject);
        child.on('exit', (code) =>
            code === 0 ? resolve() : reject(new Error(`${command} failed in ${cwd} (${code})`)),
        );
    });
}

function digest(files, names, options) {
    const hash = createHash('sha256');
    hash.update(JSON.stringify([process.platform, process.arch, process.version, options]));
    for (const name of names) {
        hash.update(JSON.stringify([name, files[name].length]));
        hash.update(files[name]);
    }
    return hash.digest('hex');
}

function writeFiles(dir, files, names) {
    for (const name of names) {
        const dest = join(dir, name);
        mkdirSync(dirname(dest), { recursive: true });
        writeFileSync(dest, files[name]);
    }
}

const installing = new Map();

// Share an installation only when both manifests match byte for byte.
async function install(files) {
    const path = join(cache, digest(files, manifests, 'dependencies'));
    if (!existsSync(join(path, 'node_modules/@angular/cli/bin/ng.js'))) {
        if (!installing.has(path)) {
            const tmp = mkdtempSync(join(cache, 'install-'));
            writeFiles(tmp, files, manifests);
            const task = run('npm', ['ci', '--include=dev', '--no-audit', '--no-fund'], tmp)
                .then(() => {
                    if (!existsSync(path)) renameSync(tmp, path);
                })
                .finally(() => {
                    installing.delete(path);
                    rmSync(tmp, { recursive: true, force: true });
                });
            installing.set(path, task);
        }
        await installing.get(path);
    }
    return join(path, 'node_modules');
}

// Only completed builds for one project and mode live in this directory.
// Keep the current build and the last one used, including after reverting an edit.
export function retainRecentBuilds(output) {
    const dir = dirname(output);
    const now = new Date();
    utimesSync(output, now, now);
    const others = readdirSync(dir)
        .filter((name) => /^[a-f0-9]{64}$/.test(name))
        .map((name) => join(dir, name))
        .filter((path) => path !== output)
        .map((path) => ({ path, time: statSync(path, { throwIfNoEntry: false })?.mtimeMs }))
        .filter(({ time }) => time !== undefined)
        .sort((a, b) => b.time - a.time);
    for (const { path } of others.slice(1)) rmSync(path, { recursive: true, force: true });
}

export async function compile({ slug, files }, mode = 'production', extra = []) {
    const names = Object.keys(files).sort();
    const prefix = slug ? '/demo/' + slug + '/' : '/';
    const builds = join(cache, mode, slug ? 'demo-' + slug : 'catalog');
    const output = join(builds, digest(files, names, [mode, prefix]));
    const test = mode === 'test';
    if (!test && existsSync(join(output, 'index.html'))) {
        retainRecentBuilds(output);
        console.log('cached', prefix);
        return output;
    }
    console.log(mode, prefix);
    mkdirSync(cache, { recursive: true });
    const modules = await install(files);
    const tmp = mkdtempSync(join(tmpdir(), 'koobiq-workspace-'));
    try {
        writeFiles(tmp, files, names);
        symlinkSync(modules, join(tmp, 'node_modules'), 'junction');
        const args = test
            ? ['test', '--watch=false', ...extra]
            : ['build', '--configuration', mode, '--deploy-url', prefix, '--output-path', 'dist'];
        await run(process.execPath, [join(modules, '@angular/cli/bin/ng.js'), ...args], tmp);
        if (!test && !existsSync(output)) {
            mkdirSync(builds, { recursive: true });
            // The system temp directory and the build cache can be on different volumes.
            const staging = mkdtempSync(join(cache, 'output-'));
            try {
                cpSync(join(tmp, 'dist/browser'), staging, { recursive: true });
                if (!existsSync(output)) renameSync(staging, output);
            } finally {
                rmSync(staging, { recursive: true, force: true });
            }
        }
        if (!test) retainRecentBuilds(output);
        return output;
    } finally {
        rmSync(tmp, { recursive: true, force: true });
    }
}
