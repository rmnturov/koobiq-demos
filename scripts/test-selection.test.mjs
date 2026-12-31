import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { project, readCatalog, root } from './projects.mjs';
import { testSelection } from './test-selection.mjs';

const catalog = project();
const markdown = project(readCatalog().find(({ slug }) => slug === 'markdown-playground'));
const grid = project(readCatalog().find(({ slug }) => slug === 'grid-cell-edit'));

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
    assert.deepEqual(forProject(markdown), files.map((name) => '--include=' + name));
});

test('a filter without matches fails the command', () => {
    const result = spawnSync(process.execPath, ['scripts/build.mjs', 'test', '--include=missing.spec.ts'], {
        cwd: root,
        encoding: 'utf8',
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /No tests found matching: missing.spec.ts/);
});
