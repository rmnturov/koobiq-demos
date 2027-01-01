import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { WebSocket } from 'ws';
import { createDevServer } from './dev-server.mjs';
import { projectChanges } from './watch-projects.mjs';

async function fixture(t, build, load) {
    const dir = mkdtempSync(join(tmpdir(), 'demo-server-'));
    writeFileSync(join(dir, 'index.html'), '<body>latest</body>');
    const { server, invalidate } = createDevServer(async (demo) => {
        await build?.(demo);
        return dir;
    }, load);
    server.listen(0, '127.0.0.1');
    t.after(() => {
        server.close();
        server.closeAllConnections();
        rmSync(dir, { recursive: true, force: true });
    });
    await once(server, 'listening');
    const get = (path, init = {}) =>
        fetch('http://127.0.0.1:' + server.address().port + path, {
            signal: AbortSignal.timeout(5000),
            ...init,
        });
    function subscribe(html) {
        const match = html.match(/new WebSocket\("([^"]+)"\)/);
        assert.ok(match, 'page subscribes to live reload');
        const socket = new WebSocket('ws://127.0.0.1:' + server.address().port + match[1]);
        t.after(() => socket.terminate());
        return socket;
    }
    return { get, invalidate, subscribe };
}

async function expectReload(socket) {
    const [data] = await once(socket, 'message', { signal: AbortSignal.timeout(5000) });
    assert.equal(data.toString(), 'reload');
}

test('multiple tabs can subscribe and still load the next page', async (t) => {
    const { get, invalidate, subscribe } = await fixture(t);
    const html = await (await get('/demo/hello')).text();
    const sockets = Array.from({ length: 8 }, () => subscribe(html));
    await Promise.all(sockets.map((socket) => once(socket, 'open')));
    assert.equal((await get('/demo/timepicker')).status, 200);
    invalidate('hello');
    await Promise.all(sockets.map(expectReload));
});

test('saves during compilation discard the old output and coalesce into one rebuild', async (t) => {
    const started = Promise.withResolvers();
    const first = Promise.withResolvers();
    let builds = 0;
    const { get, invalidate } = await fixture(t, () => {
        if (++builds === 1) {
            started.resolve();
            return first.promise;
        }
    });
    const response = get('/demo/hello');
    await started.promise;
    invalidate('hello');
    invalidate('hello');
    first.resolve();
    assert.match(await (await response).text(), /latest/);
    assert.equal(builds, 2);
});

test('a change in another demo does not invalidate this build', async (t) => {
    let builds = 0;
    const { get, invalidate } = await fixture(t, () => {
        if (++builds === 1) invalidate('timepicker');
    });
    assert.equal((await get('/demo/hello')).status, 200);
    assert.equal(builds, 1);
});

test('a save before WebSocket connects is replayed to the stale page', async (t) => {
    const { get, invalidate, subscribe } = await fixture(t);
    const html = await (await get('/demo/hello')).text();
    invalidate('hello');
    await expectReload(subscribe(html));
});

test('demo URLs with trailing slashes redirect to the canonical path', async (t) => {
    const { get } = await fixture(t);
    for (const [input, expected] of [
        ['/demo/hello/', '/demo/hello'],
        ['/demo/hello/?theme=dark', '/demo/hello?theme=dark'],
        ['/example/non-modal-window/', '/example/non-modal-window'],
    ]) {
        const response = await get(input, { redirect: 'manual' });
        assert.equal(response.status, 308);
        assert.equal(response.headers.get('location'), expected);
    }
});

test('the 500 page stays subscribed and the next save restores the demo', async (t) => {
    t.mock.method(console, 'error', () => {});
    let broken = true;
    const { get, invalidate, subscribe } = await fixture(t, () => {
        if (broken) throw new Error('compiler failed');
    });
    const response = await get('/demo/hello');
    assert.equal(response.status, 500);
    const socket = subscribe(await response.text());
    await once(socket, 'open');
    broken = false;
    invalidate('hello');
    await expectReload(socket);
    const recovered = await get('/demo/hello');
    assert.equal(recovered.status, 200);
    assert.match(await recovered.text(), /latest/);
});

test('catalog changes preserve other open demos, including on registry additions', async (t) => {
    const { get, subscribe, invalidate } = await fixture(t);
    const paths = ['/', '/demo/hello', '/demo/timepicker'];
    const html = await Promise.all(paths.map(async (path) => (await get(path)).text()));
    const sockets = html.map(subscribe);
    await Promise.all(sockets.map((socket) => once(socket, 'open')));
    const reloaded = [];
    sockets.forEach((socket, i) => socket.on('message', () => reloaded.push(paths[i])));
    let demos = [{ slug: 'hello' }, { slug: 'timepicker' }];
    const changed = projectChanges(invalidate, () => demos);
    demos = [...demos, { slug: 'new-demo' }];
    changed('catalog', join('src', 'demos', 'catalog.json'));
    await expectReload(sockets[0]);
    demos = [{ slug: 'hello', title: 'Updated' }, ...demos.slice(1)];
    changed('catalog', join('src', 'demos', 'catalog.json'));
    await Promise.all(sockets.slice(0, 2).map(expectReload));
    assert.deepEqual(reloaded.sort(), ['/', '/', '/demo/hello']);
});

test('catalog source edits and template version edits only affect their own projects', () => {
    const changes = [];
    const changed = projectChanges(
        (slug) => changes.push(slug),
        () => [{ slug: 'hello' }, { slug: 'timepicker' }],
        (slug, version) => (slug === 'hello' ? 'v2' : 'v1') === version,
    );
    changed('catalog', join('src', 'app', 'app.routes.ts'));
    assert.deepEqual(changes.splice(0), ['']);
    changed('templates', join('v2', 'src', 'styles.scss'));
    assert.deepEqual(changes.splice(0), ['hello']);
    changed('templates', join('v1', 'src', 'styles.scss'));
    assert.deepEqual(changes.splice(0), ['', 'timepicker']);
});

test('repairing the registry reloads the failed page but leaves healthy tabs alone', async (t) => {
    t.mock.method(console, 'error', () => {});
    let broken = false;
    const load = () => {
        if (broken) throw new SyntaxError('invalid registry');
        return [{ slug: 'hello' }];
    };
    const { get, subscribe, invalidate } = await fixture(t, undefined, load);
    const changed = projectChanges(invalidate, load);
    const registry = join('src', 'demos', 'catalog.json');
    const healthy = subscribe(await (await get('/demo/hello')).text());
    await once(healthy, 'open');
    const reload = t.mock.fn();
    healthy.on('message', reload);

    broken = true;
    changed('catalog', registry);
    const response = await get('/demo/hello');
    assert.equal(response.status, 500);
    const failed = subscribe(await response.text());
    await once(failed, 'open');
    broken = false;
    changed('catalog', registry);
    await expectReload(failed);
    assert.equal((await get('/demo/hello')).status, 200);
    assert.equal(reload.mock.callCount(), 0);
});

test('a malformed catalog at startup does not prevent watching for its repair', (t) => {
    t.mock.method(console, 'error', () => {});
    let broken = true;
    const changes = [];
    const changed = projectChanges(
        (slug) => changes.push(slug),
        () => {
            if (broken) throw new SyntaxError('invalid registry');
            return [{ slug: 'hello' }];
        },
    );
    broken = false;
    changed('catalog', join('src', 'demos', 'catalog.json'));
    assert.deepEqual(changes, ['', 'hello']);
});
