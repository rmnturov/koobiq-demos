import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createDevServer } from './dev-server.mjs';

async function fixture(t, build) {
    const dir = mkdtempSync(join(tmpdir(), 'demo-server-'));
    writeFileSync(join(dir, 'index.html'), '<body>latest</body>');
    const { app, invalidate } = createDevServer(async (demo) => {
        await build?.(demo);
        return dir;
    });
    const server = app.listen(0, '127.0.0.1');
    t.after(() => {
        server.close();
        server.closeAllConnections();
        rmSync(dir, { recursive: true, force: true });
    });
    await once(server, 'listening');
    const get = (path) =>
        fetch('http://127.0.0.1:' + server.address().port + path, { signal: AbortSignal.timeout(5000) });
    return { get, invalidate };
}

function eventPath(html) {
    const match = html.match(/new EventSource\("([^"]+)"\)/);
    assert.ok(match, 'page subscribes to live reload');
    return match[1];
}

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

test('a save before EventSource connects is replayed to the stale page', async (t) => {
    const { get, invalidate } = await fixture(t);
    const path = eventPath(await (await get('/demo/hello')).text());
    invalidate();
    const events = await get(path);
    assert.equal(await events.text(), 'data: reload\n\n');
});

test('the 500 page stays subscribed and the next save restores the demo', async (t) => {
    t.mock.method(console, 'error', () => {});
    let broken = true;
    const { get, invalidate } = await fixture(t, () => {
        if (broken) throw new Error('compiler failed');
    });
    const response = await get('/demo/hello');
    assert.equal(response.status, 500);
    const events = await get(eventPath(await response.text()));
    broken = false;
    invalidate('hello');
    const reader = events.body.getReader();
    assert.equal(new TextDecoder().decode((await reader.read()).value), 'data: reload\n\n');
    await reader.cancel();
    const recovered = await get('/demo/hello');
    assert.equal(recovered.status, 200);
    assert.match(await recovered.text(), /latest/);
});
