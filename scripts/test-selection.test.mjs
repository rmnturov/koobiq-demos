import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { project, readCatalog, root } from './projects.mjs';
import { takeTestBatch, testSelection } from './test-selection.mjs';
import { projectChanges } from './watch-projects.mjs';

const catalog = project();
const markdown = project(readCatalog().find(({ slug }) => slug === 'markdown-playground'));
const grid = project(readCatalog().find(({ slug }) => slug === 'grid-cell-edit'));

test('watch keeps demo edits until the same catalog is restored and consumes them once', (t) => {
    t.mock.method(console, 'error', () => {});
    let json = '[{"slug":"hello"},{"slug":"other"}]';
    const original = json;
    const load = () => JSON.parse(json);
    const pending = new Set();
    const change = projectChanges((slug) => pending.add(slug), load);
    const registry = join('src', 'demos', 'catalog.json');
    json = '{';
    change('catalog', registry);
    change('src/demos', join('hello', 'hello.spec.ts'));
    assert.throws(() => takeTestBatch(pending, load), SyntaxError);
    json = original;
    change('catalog', registry);
    const batch = takeTestBatch(pending, load);
    assert.deepEqual(batch.changed, new Set(['', 'hello']));
    change('src/demos', join('other', 'other.spec.ts'));
    assert.deepEqual(takeTestBatch(pending, load).changed, new Set(['other']));
    assert.equal(pending.size, 0);
});

test('a repository spec path selects only its demo and maps to the workspace', () => {
    const { forProject } = testSelection([
        '--watch=false',
        '--include=src/demos/markdown-playground/article-grid.component.spec.ts',
        '--coverage',
    ]);
    assert.equal(forProject(catalog), undefined);
    assert.equal(forProject(grid), undefined);
    assert.deepEqual(forProject(markdown), [
        '--coverage',
        '--include=src/demos/example/article-grid.component.spec.ts',
    ]);
});

test('excluding the demo directory keeps the entire catalog including its registry', () => {
    const { forProject } = testSelection(['--include=catalog', '--exclude=src/demos']);
    const all = testSelection(['--include=catalog']).forProject(catalog);
    assert.ok(all.includes('--include=src/demos/demos.registry.spec.ts'));
    assert.deepEqual(forProject(catalog), all);
});

test('selecting the demo directory or its glob never selects the catalog registry', () => {
    for (const pattern of ['src/demos', 'src/demos/**/*.spec.ts']) {
        const { forProject } = testSelection(['--include=' + pattern]);
        assert.equal(forProject(catalog), undefined);
        assert.ok(forProject(markdown).includes('--include=src/demos/example/article-grid.component.spec.ts'));
    }
});

test('repeated includes can select demo globs and catalog tests together', () => {
    const { forProject } = testSelection([
        '--include',
        'src/demos/markdown-playground/**/*.spec.ts',
        '--include=./catalog/src/app/app.spec.ts',
    ]);
    assert.deepEqual(forProject(catalog), ['--include=src/app/app.spec.ts']);
    assert.equal(forProject(grid), undefined);
    const files = Object.keys(markdown.files).filter((file) => file.endsWith('.spec.ts'));
    assert.ok(files.length > 1);
    assert.deepEqual(
        forProject(markdown),
        files.map((name) => '--include=' + name),
    );
});

test('a filter without matches fails the command', () => {
    const result = spawnSync(process.execPath, ['scripts/test.mjs', '--include=missing.spec.ts'], {
        cwd: root,
        encoding: 'utf8',
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /No tests found matching: missing.spec.ts/);
});

test('source paths select the companion spec and exclusions apply to original paths', () => {
    const source = 'src/demos/markdown-playground/article-grid.component.ts';
    assert.deepEqual(testSelection(['--include', source]).forProject(markdown), [
        '--include=src/demos/example/article-grid.component.spec.ts',
    ]);
    assert.deepEqual(testSelection(['--include=src/demos/markdown-playground/*.component.ts']).forProject(markdown), [
        '--include=src/demos/example/article-grid.component.spec.ts',
    ]);
    for (const excludedPath of [source, source.replace('.ts', '.spec.ts')]) {
        const { forProject } = testSelection([
            '--include=src/demos/markdown-playground/**/*.spec.ts',
            '--exclude',
            excludedPath,
        ]);
        assert.deepEqual(forProject(markdown), ['--include=src/demos/example/markdown-playground.demo.spec.ts']);
    }
    const excluded = testSelection(['--exclude=src/demos/markdown-playground', '--exclude=catalog/**']);
    assert.equal(excluded.forProject(markdown), undefined);
    assert.equal(excluded.forProject(catalog), undefined);
    assert.ok(excluded.forProject(grid).length);
});

test('watch mode stays in the repository and reports use persistent project directories', () => {
    const selection = testSelection(['--watch', '--reporters=junit', '--output-file', 'results.xml']);
    assert.equal(selection.watch, true);
    for (const [app, dir] of [
        [catalog, 'catalog'],
        [markdown, 'demo-markdown-playground'],
    ]) {
        assert.deepEqual(selection.forProject(app), [
            '--reporters=junit',
            '--output-file=' + join(root, 'test-results', dir, 'results.xml'),
        ]);
    }
    assert.deepEqual(testSelection(['--output-file=./results.xml']).forProject(catalog), [
        '--output-file=' + join(root, 'test-results/catalog/results.xml'),
    ]);
    const custom = testSelection(['--watch=false', '--output-file=artifacts/test.json']);
    assert.equal(custom.watch, false);
    assert.deepEqual(custom.forProject(grid), [
        '--output-file=' + join(root, 'artifacts/demo-grid-cell-edit/test.json'),
    ]);
});

test('an unselected demo with a broken manifest cannot block test discovery', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'demo-selection-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    cpSync(join(root, 'scripts'), join(dir, 'scripts'), { recursive: true });
    symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'), 'junction');
    mkdirSync(join(dir, 'catalog/src/demos'), { recursive: true });
    writeFileSync(join(dir, 'catalog/src/demos/catalog.json'), '[{"slug":"broken"},{"slug":"selected"}]');
    for (const slug of ['broken', 'selected']) {
        const folder = join(dir, 'src/demos', slug);
        mkdirSync(folder, { recursive: true });
        writeFileSync(join(folder, 'demo.spec.ts'), '');
        writeFileSync(join(folder, 'package.json'), slug === 'broken' ? '{' : '{"demoTemplate":"v1"}');
    }
    const result = spawnSync(process.execPath, ['scripts/test.mjs', '--include=src/demos/selected'], {
        cwd: dir,
        encoding: 'utf8',
    });
    // The fixture omits the selected template so no Angular installation is needed.
    assert.equal(result.status, 1);
    assert.match(result.stderr, /templates[\\/]v1/);
    assert.doesNotMatch(result.stderr, /SyntaxError/);
});

test('reports inside a watched demo do not retrigger tests or hide real source edits', () => {
    const dir = join(root, 'src/demos/markdown-playground');
    const selection = testSelection(['--watch', '--output-file=' + join(dir, 'reports/results.xml')]);
    const options = selection.forProject({ slug: 'markdown-playground' });
    const output = join(dir, 'reports/demo-markdown-playground');
    assert.deepEqual(options, ['--output-file=' + join(output, 'results.xml')]);
    assert.ok(selection.isReport(join(dir, 'reports')));
    assert.ok(selection.isReport(output));
    assert.ok(selection.isReport(join(output, 'results.xml')));
    assert.ok(!selection.isReport(join(dir, 'article-grid.component.spec.ts')));
});
