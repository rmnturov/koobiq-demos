import { readFileSync, watch } from 'node:fs';
import { join, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { readCatalog, root } from './projects.mjs';

function usesTemplate(slug, version) {
    const dir = slug ? join(root, 'src/demos', slug) : join(root, 'catalog');
    try {
        return JSON.parse(readFileSync(join(dir, 'package.json'))).demoTemplate === version;
    } catch {
        // The manifest itself may be mid-save. Its next change will also trigger a rebuild.
        return true;
    }
}

// The empty slug represents the catalog. A registry edit also changes the
// input of any demo whose own metadata was added, removed or modified.
export function projectChanges(notify, load = readCatalog, uses = usesTemplate) {
    const entries = () => new Map(load().map((demo) => [demo.slug, demo]));
    let previous = entries();

    return (dir, filename) => {
        const parts = filename?.split(sep) ?? [];
        if (parts.some((part) => part.startsWith('.') || part === 'node_modules' || part === 'dist')) return;

        if (dir === 'src/demos') {
            if (parts[0]) notify(parts[0]);
            else for (const slug of previous.keys()) notify(slug);
        } else if (dir === 'templates') {
            for (const slug of ['', ...previous.keys()]) {
                if (!parts[0] || uses(slug, parts[0])) notify(slug);
            }
        } else {
            notify('');
            if (filename && filename !== join('src', 'demos', 'catalog.json')) return;
            let current;
            try {
                current = entries();
            } catch (error) {
                // Keep the last valid snapshot if the editor is replacing the file.
                console.error(error.message);
                return;
            }
            for (const slug of new Set([...previous.keys(), ...current.keys()])) {
                if (!isDeepStrictEqual(previous.get(slug), current.get(slug))) notify(slug);
            }
            previous = current;
        }
    };
}

export function watchProjects(notify) {
    const changed = projectChanges(notify);
    for (const dir of ['src/demos', 'templates', 'catalog']) {
        watch(join(root, dir), { recursive: true }, (_, name) => changed(dir, name));
    }
}
