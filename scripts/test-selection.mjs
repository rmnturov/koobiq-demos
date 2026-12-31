import { isAbsolute, matchesGlob, parse, relative, resolve } from 'node:path';
import { root } from './projects.mjs';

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

    function forProject({ slug, files }) {
        const specs = Object.keys(files).filter((name) => name.endsWith('.spec.ts'));
        if (!specs.length) return;
        const options = [...extra];
        if (include.length || exclude.length) {
            for (const name of specs) {
                const path = slug ? name.replace('src/demos/example/', 'src/demos/' + slug + '/') : name;
                const paths = [path, path.replace(/^src\//, '')];
                if (!slug) paths.push('catalog/' + path);
                if (exclude.some((pattern) => matches(paths, pattern))) continue;
                // Angular also accepts the exact source file next to a spec.
                const included = (pattern) =>
                    matches(paths, pattern) ||
                    paths.some((file) => file.replace(/\.spec\.ts$/, '.ts') === pattern);
                if (include.length && !include.some(included)) continue;
                options.push('--include=' + name);
            }
            if (options.length === extra.length) return;
        }
        if (output) {
            const project = slug ? 'demo-' + slug : 'catalog';
            options.push('--output-file=' + resolve(output.dir, project, output.base));
        }
        return options;
    }

    return { include, exclude, watch, forProject };
}
