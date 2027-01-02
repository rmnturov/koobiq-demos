import { EnvironmentProviders, Provider, Type } from '@angular/core';

export interface DemoInfo {
    /** Unique kebab-case id; equals the folder name in `src/demos`. */
    slug: string;
    title: string;
    description: string;
    /**
     * Не показывать в каталоге. Маршрут при этом остается: на демку ссылаются статьи
     * и другие демки, и прямой адрес должен открываться.
     */
    hidden?: boolean;
    /** Set only on the copy of the metadata packaged in a downloaded ZIP. */
    standalone?: boolean;
}

export interface DemoEntry extends DemoInfo {
    loadComponent: () => Promise<Type<unknown>>;
    example?: () => Promise<Type<unknown>>;
    /** Route-level providers: put per-demo overrides here. */
    providers?: Array<Provider | EnvironmentProviders>;
}
