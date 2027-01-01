import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { unzipSync } from 'fflate';
import { archive, copyBuild, prefixInlineCssUrls, project, readCatalog, retainRecentBuilds, root, runNpm } from './projects.mjs';

const demos = readCatalog();

test('npm runs via Node even without npm on PATH and with spaces in the CLI path', async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'demo npm '));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const cli = join(dir, 'npm-cli.cjs');
    writeFileSync(cli, "require('node:fs').writeFileSync('args.json', JSON.stringify(process.argv.slice(2)))");
    const { npm_execpath, PATH } = process.env;
    try {
        process.env.npm_execpath = cli;
        process.env.PATH = '';
        await runNpm(['ci', '--include=dev'], dir);
        assert.deepEqual(JSON.parse(readFileSync(join(dir, 'args.json'))), ['ci', '--include=dev']);
    } finally {
        if (npm_execpath === undefined) delete process.env.npm_execpath;
        else process.env.npm_execpath = npm_execpath;
        if (PATH === undefined) delete process.env.PATH;
        else process.env.PATH = PATH;
    }
});

test('build output keeps Angular licenses when present and supports development without them', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'demo-output-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const dist = join(dir, 'dist');
    mkdirSync(join(dist, 'browser'), { recursive: true });
    writeFileSync(join(dist, 'browser/index.html'), 'app');
    copyBuild(dist, join(dir, 'development'));
    assert.deepEqual(readdirSync(join(dir, 'development')), ['index.html']);
    writeFileSync(join(dist, '3rdpartylicenses.txt'), 'license text');
    copyBuild(dist, join(dir, 'production'));
    assert.equal(readFileSync(join(dir, 'production/3rdpartylicenses.txt'), 'utf8'), 'license text');
    assert.equal(readFileSync(join(dir, 'production/index.html'), 'utf8'), 'app');
});

test('inline critical CSS URLs resolve inside the demo deploy path', () => {
    const html =
        '<style>@font-face{src:url("./media/Inter-Regular.woff2?v=4.1")}@font-face{src:url(\'./media/kbq-icons.woff2\')}</style>';
    assert.equal(
        prefixInlineCssUrls(html, '/demo/hello/'),
        '<style>@font-face{src:url("/demo/hello/media/Inter-Regular.woff2?v=4.1")}@font-face{src:url(\'/demo/hello/media/kbq-icons.woff2\')}</style>',
    );
    assert.equal(prefixInlineCssUrls(html, '/'), html.replaceAll('./media/', '/media/'));
});

test('every demo, including hidden ones, has a unique catalog entry', () => {
    const folders = readdirSync(join(root, 'src/demos'), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name);
    assert.deepEqual(demos.map((demo) => demo.slug).sort(), folders.sort());
    assert.ok(demos.find((demo) => demo.slug === 'time-input')?.hidden);
});

test('the generator rejects the Git-ignored dist directory before installing dependencies', () => {
    const result = spawnSync(process.execPath, ['scripts/new.mjs', 'dist'], {
        cwd: root,
        encoding: 'utf8',
        env: { ...process.env, PATH: '' },
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Reserved demo slug: dist/);
    assert.throws(() => project({ slug: 'dist' }), /Invalid slug/);
});

test('the generator rejects empty or whitespace-only metadata before running npm', () => {
    for (const option of ['title', 'description']) {
        for (const value of ['', '  \t ']) {
            const result = spawnSync(
                process.execPath,
                ['scripts/new.mjs', 'empty-metadata', '--' + option + '=' + value],
                {
                    cwd: root,
                    encoding: 'utf8',
                    env: { ...process.env, PATH: '' },
                },
            );
            assert.equal(result.status, 1);
            assert.match(result.stderr, new RegExp('Expected non-empty --' + option));
        }
    }
});

test('cache eviction keeps the current and most recently used build of this project only', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'demo-cache-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const builds = join(dir, 'demo-hello');
    const names = ['a', 'b', 'c', 'd'].map((char) => char.repeat(64));
    for (const [i, name] of names.entries()) {
        mkdirSync(join(dir, 'catalog', name), { recursive: true });
        const output = join(builds, name);
        mkdirSync(output, { recursive: true });
        utimesSync(output, i + 1, i + 1);
    }
    retainRecentBuilds(join(builds, names[0]));
    assert.deepEqual(readdirSync(builds).sort(), [names[0], names[3]]);
    assert.deepEqual(readdirSync(join(dir, 'catalog')).sort(), names);
    mkdirSync(join(builds, names[1]));
    retainRecentBuilds(join(builds, names[1]));
    assert.deepEqual(readdirSync(builds).sort(), [names[0], names[1]]);
});

test('catalog compilation does not include demo code', () => {
    const { files } = project();
    assert.ok(files['src/demos/catalog.json']);
    assert.ok(!files['src/demos/example/entry.ts']);
    assert.ok(!files['src/demos/metadata.json']);
});

test('only the selected metadata and implementation enter the build', () => {
    const demo = demos.find((demo) => demo.slug === 'hello');
    const { files } = project(demo);
    assert.deepEqual(JSON.parse(files['src/demos/metadata.json']), demo);
    assert.ok(!files['src/demos/catalog.json']);
    assert.ok(!Object.keys(files).some((name) => name.includes('timepicker')));
    assert.throws(() => project({ slug: '../outside' }));
});

for (const demo of demos) {
    test(demo.slug + ' ZIP is a complete project with pinned dependencies', () => {
        const app = project(demo);
        const zip = unzipSync(archive(app));
        const get = (name) => Buffer.from(zip[demo.slug + '/' + name]);
        assert.deepEqual(JSON.parse(get('src/demos/metadata.json')), { ...demo, standalone: true });
        // The build uses the same app object immediately after packaging.
        assert.deepEqual(JSON.parse(app.files['src/demos/metadata.json']), demo);
        const pkg = JSON.parse(get('package.json'));
        const lock = JSON.parse(get('package-lock.json'));
        for (const [name, version] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) {
            assert.equal(lock.packages['node_modules/' + name].version, version, name);
        }
        for (const file of ['angular.json', 'src/main.ts', 'src/styles.scss', 'src/demos/example/entry.ts']) {
            assert.deepEqual(get(file), app.files[file]);
        }
        assert.ok(!Object.keys(zip).some((name) => /\/(node_modules|dist|\.angular)\//.test(name)));
        assert.equal(pkg.scripts.start, 'ng serve');
    });
}
