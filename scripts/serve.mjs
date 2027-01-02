import { parseArgs } from 'node:util';
import { createDevServer } from './dev-server.mjs';
import { watchProjects } from './watch-projects.mjs';

const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { port: { type: 'string', default: '4200' }, host: { type: 'string', default: 'localhost' } },
});
const [selected] = positionals;
if (process.env.npm_lifecycle_event === 'demo:start' && !selected) throw new Error('Expected demo slug');

const { server, invalidate, outputFor } = createDevServer();

watchProjects(invalidate);

if (selected && (await outputFor(selected)).missing) throw new Error('Unknown demo: ' + selected);

server.listen(Number(values.port), values.host, () => {
    console.log(`http://${values.host}:${values.port}/${selected ? 'demo/' + selected : ''}`);
});
