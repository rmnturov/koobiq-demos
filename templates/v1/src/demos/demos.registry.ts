import { DemoEntry } from './demo.types';
import { entry } from './example/entry';
import metadata from './metadata.json';

export const demo: DemoEntry = { ...metadata, ...entry };

export function findDemo(slug: string): DemoEntry | undefined {
    return slug === demo.slug ? demo : undefined;
}

/** Other demos are available only on the catalog site. */
export function demoLink(label: string, slug: string): string {
    return demo.standalone ? label : `[${label}](/demo/${slug})`;
}
