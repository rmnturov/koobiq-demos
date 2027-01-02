import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import express from 'express';
import { WebSocketServer } from 'ws';
import { archive, compile, project, readCatalog, slugPattern } from './projects.mjs';

export function createDevServer(build = (demo) => compile(project(demo), 'development'), load = readCatalog) {
    const find = (slug) => load().find((item) => item.slug === slug);
    const app = express();
    const server = createServer(app);
    const events = new WebSocketServer({ server, path: '/events', clientTracking: false });
    const outputs = new Map();
    const pending = new Map();
    const clients = new Map();
    const versions = new Map();
    const timers = new Map();
    const versionFor = (slug) => versions.get(slug) ?? 0;

    function invalidate(slug) {
        versions.set(slug, versionFor(slug) + 1);
        clearTimeout(timers.get(slug));
        timers.set(
            slug,
            setTimeout(() => {
                timers.delete(slug);
                for (const [socket, client] of clients) {
                    if (slug === client.slug && client.version !== versionFor(slug)) socket.send('reload');
                }
            }, 150),
        );
    }

    // WebSocket upgrades leave the browser's HTTP connection pool free for other tabs.
    events.on('connection', (socket, req) => {
        const { searchParams } = new URL(req.url, 'http://localhost');
        const slug = searchParams.get('slug');
        const version = Number(searchParams.get('version'));
        socket.on('error', () => socket.terminate());
        socket.on('close', () => clients.delete(socket));
        // A save between sending the HTML and opening the socket must also trigger a reload.
        if (version !== versionFor(slug)) return socket.send('reload');
        clients.set(socket, { slug, version });
    });

    async function buildLatest(slug) {
        while (true) {
            const version = versionFor(slug);
            let demo;
            try {
                if (slug) demo = find(slug);
            } catch (error) {
                // Only this error page needs a reload on the next catalog save,
                // even if the demo metadata is identical to the last valid entry.
                console.error(error);
                return { reloadSlug: '', version: versionFor('') };
            }
            if (slug && !demo) return { missing: true };
            try {
                const output = await build(demo);
                if (version !== versionFor(slug)) continue;
                outputs.set(slug, output);
                return { output, version };
            } catch (error) {
                if (version !== versionFor(slug)) continue;
                console.error(error);
                return { version };
            }
        }
    }

    function outputFor(slug) {
        if (!pending.has(slug)) {
            pending.set(
                slug,
                buildLatest(slug).finally(() => pending.delete(slug)),
            );
        }
        return pending.get(slug);
    }

    async function render(res, slug = '') {
        if (slug && !slugPattern.test(slug)) return res.redirect('/');
        const { output, version, missing, reloadSlug = slug } = await outputFor(slug);
        if (missing) return res.redirect('/');
        const reload = `<script>
            (function connect() {
                const socket = new WebSocket("/events?slug=${reloadSlug}&version=${version}");
                socket.onclose = () => setTimeout(connect, 1000);
                socket.onmessage = () => {
                    socket.onclose = null;
                    socket.close();
                    location.reload();
                };
            })();
        </script>`;
        res.set('Cache-Control', 'no-store');
        if (!output) {
            return res.status(500).send(`<!doctype html><html lang="ru"><meta charset="utf-8">
                <title>Ошибка сборки</title><h1>Не удалось собрать страницу</h1>
                <p>Подробности в терминале. Исправьте ошибку и сохраните файл. Страница обновится автоматически.</p>
                ${reload}</html>`);
        }
        const html = readFileSync(join(output, 'index.html'), 'utf8');
        res.send(html.replace('</body>', reload + '</body>'));
    }

    app.use((req, res, next) => {
        if (req.path === '/' || !req.path.endsWith('/')) return next();
        const target = req.path.replace(/\/+$/, '') || '/';
        res.redirect(308, target + req.url.slice(req.path.length));
    });
    app.get('/', (_, res) => render(res));
    app.get('/demo/:slug', (req, res) => render(res, req.params.slug));
    app.get('/example/non-modal-window', (_, res) => render(res, 'non-modal-window'));
    app.get('/downloads/:slug.zip', (req, res) => {
        const demo = find(req.params.slug);
        if (!demo) return res.sendStatus(404);
        res.attachment(demo.slug + '.zip').send(Buffer.from(archive(project(demo))));
    });
    app.use('/demo/:slug', (req, res, next) => {
        const dir = outputs.get(req.params.slug);
        if (!dir) return res.sendStatus(404);
        express.static(dir)(req, res, next);
    });
    app.use((req, res, next) => {
        const dir = outputs.get('') ?? outputs.values().next().value;
        if (!dir) return res.sendStatus(404);
        express.static(dir)(req, res, next);
    });

    return { server, invalidate, outputFor };
}
