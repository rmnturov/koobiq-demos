import { globSync } from 'node:fs';
import { isAbsolute, join, matchesGlob, parse, relative, resolve } from 'node:path';
import { readCatalog, root } from './projects.mjs';

// Only consume edits once the registry is readable. Later saves go into the next batch.
export function takeTestBatch(pending, load = readCatalog) {
    const demos = load();
    const changed = new Set(pending);
    pending.clear();
    return { demos, changed };
}

function normalize(value) {
    const path = isAbsolute(value) ? relative(root, value) : value;
    return path.replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/$/, '');
}

function matches(paths, pattern) {
    return paths.some((file) => file.startsWith(pattern + '/') || matchesGlob(file, pattern));
}

// Match repository paths before translating to the isolated Angular workspace.
export function testSelection(args) {
    const include = [];
    const exclude = [];
    const extra = [];
    let watch = false;
    let output;
    const reportPaths = new Set();
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === '--no-watch' || arg === '--watch' || arg.startsWith('--watch=')) {
            let value = arg.split('=')[1];
            if (arg === '--watch' && ['true', 'false'].includes(args[i + 1])) value = args[++i];
            if (value !== undefined && !['true', 'false'].includes(value)) {
                throw new Error('Expected --watch=true or --watch=false');
            }
            watch = arg !== '--no-watch' && value !== 'false';
            continue;
        }
        const option = arg.split('=', 1)[0];
        if (!['--include', '--exclude', '--output-file'].includes(option)) {
            extra.push(arg);
            continue;
        }
        const value = arg === option ? args[++i] : arg.slice(option.length + 1);
        if (!value || value.startsWith('--')) throw new Error('Expected a path after ' + option);
        if (option === '--output-file') {
            output = parse(resolve(root, value));
            // Writing to the catalog source tree would retrigger the watcher.
            if (output.dir === resolve(root)) output.dir = resolve(root, 'test-results');
        } else if (option === '--include') include.push(normalize(value));
        else exclude.push(normalize(value));
    }

    // Discover specs without reading any package.json or assembling a workspace.
    function forProject({ slug } = {}) {
        const specs = globSync('**/*.spec.ts', {
            cwd: slug ? join(root, 'src/demos', slug) : join(root, 'catalog'),
            exclude: ['**/node_modules/**', '**/dist/**'],
        });
        if (!specs.length) return;
        const options = [...extra];
        if (include.length || exclude.length) {
            for (const spec of specs) {
                const name = spec.replaceAll('\\', '/');
                const path = slug ? 'src/demos/' + slug + '/' + name : name;
                const paths = [path, path.replace(/^src\//, '')];
                if (!slug) paths.push('catalog/' + path);
                if (exclude.some((pattern) => matches(paths, pattern))) continue;
                // Angular also accepts the exact source file next to a spec.
                const included = (pattern) =>
                    matches(paths, pattern) ||
                    paths.some((file) => file.replace(/\.spec\.ts$/, '.ts') === pattern);
                if (include.length && !include.some(included)) continue;
                options.push('--include=' + (slug ? 'src/demos/example/' : '') + name);
            }
            if (options.length === extra.length) return;
        }
        if (output) {
            const project = slug ? 'demo-' + slug : 'catalog';
            const directory = join(output.dir, project);
            const report = join(directory, output.base);
            // Creating report directories can also generate file system events.
            reportPaths.add(output.dir);
            reportPaths.add(directory);
            reportPaths.add(report);
            options.push('--output-file=' + report);
        }
        return options;
    }

    return { include, exclude, watch, forProject, isReport: (path) => reportPaths.has(path) };
}
