import { compile, project, readCatalog } from './projects.mjs';
import { takeTestBatch, testSelection } from './test-selection.mjs';
import { watchProjects } from './watch-projects.mjs';

const tests = testSelection(process.argv.slice(2));

async function run(demos, changed) {
    const queue = [undefined, ...demos].filter((demo) => !changed || changed.has(demo?.slug ?? ''));
    let tested = false;
    async function worker() {
        while (queue.length) {
            const demo = queue.shift();
            try {
                const options = tests.forProject(demo);
                if (!options) continue;
                tested = true;
                await compile(project(demo), 'test', options);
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
    await run(readCatalog());
} else {
    // Angular sees a temporary snapshot. Watch the repository instead and
    // rebuild only the affected snapshots, including edits made during a run.
    const pending = new Set();
    let initial = true;
    let running = false;
    let timer;
    async function rerun() {
        let batch;
        try {
            batch = takeTestBatch(pending);
        } catch (error) {
            // Wait for a new file event instead of retrying the invalid catalog in a loop.
            console.error(error.message);
            return;
        }
        running = true;
        try {
            const changed = initial ? undefined : batch.changed;
            initial = false;
            await run(batch.demos, changed);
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
        timer = setTimeout(rerun, 150);
    }
    watchProjects((slug) => {
        pending.add(slug);
        if (!running) schedule();
    }, tests.isReport);
    await rerun();
}
