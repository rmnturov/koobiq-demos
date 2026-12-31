import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { readCatalog, registry, root, run, slugPattern } from './projects.mjs';

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        koobiq: { type: 'string', default: '21' },
        tokens: { type: 'string', default: '4' },
        icons: { type: 'string', default: '12' },
        title: { type: 'string' },
        description: { type: 'string' },
    },
});
const [slug] = positionals;
if (slug === 'dist') throw new Error('Reserved demo slug: dist (ignored by Git)');
if (positionals.length !== 1 || !slugPattern.test(slug)) throw new Error('Expected one kebab-case slug');

const title = (values.title ?? slug).trim();
const description = (values.description ?? slug).trim();
if (!title) throw new Error('Expected non-empty --title');
if (!description) throw new Error('Expected non-empty --description');

const dest = join(root, 'src/demos', slug);
if (existsSync(dest) || readCatalog().some((demo) => demo.slug === slug))
    throw new Error('Already exists: ' + slug);

const tmp = mkdtempSync(join(root, '.new-demo-'));
const json = (value) => JSON.stringify(value, null, 2) + '\n';
try {
    const pkg = JSON.parse(readFileSync(join(root, 'catalog/package.json')));
    Object.assign(pkg.dependencies, {
        '@koobiq/components': values.koobiq,
        '@koobiq/angular-luxon-adapter': values.koobiq,
        '@koobiq/design-tokens': values.tokens,
        '@koobiq/icons': values.icons,
    });
    writeFileSync(join(tmp, 'package.json'), json(pkg));
    await run('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'], tmp);
    const lock = JSON.parse(readFileSync(join(tmp, 'package-lock.json')));
    for (const name of Object.keys(pkg.dependencies)) {
        const version = lock.packages['node_modules/' + name].version;
        pkg.dependencies[name] = lock.packages[''].dependencies[name] = version;
    }
    writeFileSync(join(tmp, 'package.json'), json(pkg));
    writeFileSync(join(tmp, 'package-lock.json'), json(lock));
    writeFileSync(
        join(tmp, 'entry.ts'),
        `export const entry = {
    loadComponent: () => import('./${slug}.demo').then((m) => m.Demo)
};
`,
    );
    writeFileSync(
        join(tmp, slug + '.demo.ts'),
        `import { ChangeDetectionStrategy, Component } from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';

@Component({
    selector: 'app-${slug}',
    imports: [KbqButtonModule],
    template: '<button kbq-button>Кнопка</button>',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class Demo {}
`,
    );
    const demos = readCatalog();
    demos.unshift({ slug, title, description });
    renameSync(tmp, dest);
    writeFileSync(registry, json(demos));
    console.log(
        `Created ${slug} with Koobiq ${pkg.dependencies['@koobiq/components']}. npm run demo:start -- ${slug}`,
    );
} finally {
    rmSync(tmp, { recursive: true, force: true });
}
