import { readFileSync, watch } from 'node:fs';
import { join, sep } from 'node:path';
import { parseArgs } from 'node:util';
import express from 'express';
import { archive, compile, project, readCatalog, root } from './projects.mjs';

const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { port: { type: 'string', default: '4200' }, host: { type: 'string', default: 'localhost' } },
});
const [selected] = positionals;
if (process.env.npm_lifecycle_event === 'demo:start' && !selected) throw new Error('Expected demo slug');
const find = (slug) => readCatalog().find((item) => item.slug === slug);
if (selected && !find(selected)) throw new Error('Unknown demo: ' + selected);

const app = express();
const outputs = new Map();
const pending = new Map();
const clients = new Map();

app.get('/events', (req, res) => {
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    res.flushHeaders();
    clients.set(res, req.query.slug);
    res.on('close', () => clients.delete(res));
});

for (const dir of ['src/demos', 'templates', 'catalog']) {
    const timers = new Map();
    watch(join(root, dir), { recursive: true }, (_, name) => {
        if (name?.includes('node_modules')) return;
        const slug = dir === 'src/demos' ? name?.split(sep)[0] : undefined;
        clearTimeout(timers.get(slug));
        timers.set(
            slug,
            setTimeout(() => {
                timers.delete(slug);
                for (const [client, current] of clients) {
                    if (!slug || slug === current) client.write('data: reload\n\n');
                }
            }, 150),
        );
    });
}

async function outputFor(demo) {
    const slug = demo?.slug;
    if (!pending.has(slug)) {
        const task = compile(project(demo), 'development').finally(() => pending.delete(slug));
        pending.set(slug, task);
    }
    const output = await pending.get(slug);
    outputs.set(slug, output);
    return output;
}

async function render(res, demo) {
    const output = await outputFor(demo);
    const reload = `<script>new EventSource("/events?slug=${demo?.slug ?? ''}").onmessage = () => location.reload()</script>`;
    const html = readFileSync(join(output, 'index.html'), 'utf8');
    res.set('Cache-Control', 'no-store').send(html.replace('</body>', reload + '</body>'));
}

app.get('/', (_, res) => render(res));
app.get(['/demo/:slug', '/example/non-modal-window'], (req, res) => {
    const demo = find(req.params.slug ?? 'non-modal-window');
    return demo ? render(res, demo) : res.redirect('/');
});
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
    const dir = outputs.get() ?? outputs.values().next().value;
    if (!dir) return res.sendStatus(404);
    express.static(dir)(req, res, next);
});

if (selected) await outputFor(find(selected));

app.listen(Number(values.port), values.host, () => {
    console.log(`http://${values.host}:${values.port}/${selected ? 'demo/' + selected : ''}`);
});
