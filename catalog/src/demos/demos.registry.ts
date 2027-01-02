import { DemoInfo } from './demo.types';
import catalog from './catalog.json';

export const DEMOS: readonly DemoInfo[] = catalog;

export function findDemo(slug: string): DemoInfo | undefined {
    return DEMOS.find((demo) => demo.slug === slug);
}
