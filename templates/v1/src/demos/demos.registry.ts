import { DemoEntry } from './demo.types';
import { entry } from './example/entry';
import metadata from './metadata.json';

export const demo: DemoEntry = { ...metadata, ...entry };

export function findDemo(slug: string): DemoEntry | undefined {
    return slug === demo.slug ? demo : undefined;
}
