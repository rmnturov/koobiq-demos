import { matchesGlob } from 'node:path';

// Match the paths developers see in the repository before passing Angular
// the corresponding paths inside each isolated workspace.
export function testSelection(args) {
    const include = [];
    const extra = [];
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === '--watch=false') continue;
        if (arg !== '--include' && !arg.startsWith('--include=')) {
            extra.push(arg);
            continue;
        }
        const value = arg === '--include' ? args[++i] : arg.slice('--include='.length);
        if (!value || value.startsWith('--')) throw new Error('Expected a path after --include');
        include.push(value.replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/$/, ''));
    }

    function forProject({ slug, files }) {
        const specs = Object.keys(files).filter((name) => name.endsWith('.spec.ts'));
        if (!specs.length) return;
        if (!include.length) return extra;
        const selected = specs.filter((name) => {
            const path = slug ? name.replace('src/demos/example/', 'src/demos/' + slug + '/') : name;
            const paths = [path, path.replace(/^src\//, '')];
            if (!slug) paths.push('catalog/' + path);
            return include.some((pattern) =>
                paths.some((file) => file.startsWith(pattern + '/') || matchesGlob(file, pattern)),
            );
        });
        if (selected.length) return [...extra, ...selected.map((name) => '--include=' + name)];
    }

    return { include, forProject };
}
