import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { zipSync } from 'fflate';

const sharedSources = {
    'window-resize': [join('non-modal-window', 'window-bounds.ts')],
    'list-drilldown': [
        join('drilldown-menu', 'menu', 'drilldown-menu-transition.ts'),
        join('grid-auto-refresh', 'incident-model.ts')
    ],
    'list-auto-refresh': [
        'animated-notice-text.scss',
        'animated-notice-text.ts',
        'auto-refresh-controller.ts',
        'demo-url-settings.ts',
        'incident-model.ts',
        'incident-server.ts',
        'new-records-notice.html',
        'new-records-notice.scss',
        'new-records-notice.ts'
    ].map((file) => join('grid-auto-refresh', file))
};

function collectFiles(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = join(dir, entry.name);
        return entry.isDirectory() ? collectFiles(full) : [full];
    });
}

/** Packs each demo and its shared sources into `<outDir>/<slug>.zip`; returns the slugs. */
export async function zipDemos({ demosDir, outDir }) {
    mkdirSync(outDir, { recursive: true });
    const slugs = readdirSync(demosDir)
        .filter((name) => statSync(join(demosDir, name)).isDirectory())
        .sort();

    for (const slug of slugs) {
        const folder = join(demosDir, slug);
        const entries = {};
        const sources = [
            ...collectFiles(folder),
            ...(sharedSources[slug] ?? []).map((file) => join(demosDir, file))
        ];
        for (const file of sources) {
            const inArchive = relative(demosDir, file).split(sep).join('/');
            entries[inArchive] = new Uint8Array(readFileSync(file));
        }
        writeFileSync(join(outDir, `${slug}.zip`), zipSync(entries));
    }
    return slugs;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const root = resolve(fileURLToPath(import.meta.url), '..', '..');
    const slugs = await zipDemos({ demosDir: join(root, 'src/demos'), outDir: join(root, 'public/downloads') });
    console.log(`zipped ${slugs.length} demo(s): ${slugs.join(', ')}`);
}
