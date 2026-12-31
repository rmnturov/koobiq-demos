import { compile, project, readCatalog } from './projects.mjs';
import { testSelection } from './test-selection.mjs';
import { watchProjects } from './watch-projects.mjs';

const tests = testSelection(process.argv.slice(2));

async function run(changed) {
    const queue = [undefined, ...readCatalog()].filter((demo) => !changed || changed.has(demo?.slug ?? ''));
    let tested = false;
    async function worker() {
        while (queue.length) {
            const demo = queue.shift();
            try {
                const app = project(demo);
                const options = tests.forProject(app);
                if (!options) continue;
                tested = true;
                await compile(app, 'test', options);
            } catch (error) {
                if (!tests.watch) throw error;
                console.error(demo?.slug ?? 'catalog', error.message);
            }
        }
    }
    await Promise.all([worker(), worker()]);
    if (!changed && !tested && (tests.include.length || tests.exclude.length)) {
        throw new Error(
            'No tests found matching: ' + (tests.include.join(', ') || 'remaining after --exclude'),
        );
    }
}

if (!tests.watch) {
    await run();
} else {
    // Angular sees a temporary snapshot. Watch the repository instead and
    // rebuild only the affected snapshots, including edits made during a run.
    const pending = new Set();
    let running = false;
    let timer;
    async function rerun(changed) {
        running = true;
        try {
            await run(changed);
        } catch (error) {
            console.error(error.message);
        } finally {
            running = false;
            if (pending.size) schedule();
            else console.log('Watching for changes...');
        }
    }
    function schedule() {
        clearTimeout(timer);
        timer = setTimeout(() => {
            const changed = new Set(pending);
            pending.clear();
            rerun(changed);
        }, 150);
    }
    watchProjects((slug) => {
        pending.add(slug);
        if (!running) schedule();
    });
    await rerun();
}
