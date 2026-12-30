import {
  afterRenderEffect,
  DOCUMENT,
  Directive,
  ElementRef,
  inject,
  input,
  TemplateRef,
  untracked,
  ViewContainerRef,
} from '@angular/core';
import { KbqMarkdown } from '@koobiq/components/markdown';

type ExampleContext = { $implicit: string };

@Directive({ selector: 'kbq-markdown[markdownExampleSlots]' })
export class MarkdownExampleSlots {
  readonly markdownExampleSlots = input.required<TemplateRef<ExampleContext>>();
  private readonly markdown = inject(KbqMarkdown);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly container = inject(ViewContainerRef);

  constructor() {
    // KbqMarkdown renders innerHTML. Mount Angular views only at the article's example markers.
    afterRenderEffect({
      write: (onCleanup) => {
        this.markdown.markdownText();
        const template = this.markdownExampleSlots();
        const slots = this.host.querySelectorAll<HTMLElement>(
          '.kbq-markdown__output > [data-resize-example]',
        );
        const views = untracked(() =>
          Array.from(slots, (slot) => {
            const view = this.container.createEmbeddedView(template, {
              $implicit: slot.getAttribute('data-resize-example') ?? '',
            });
            view.detectChanges();
            slot.replaceWith(...view.rootNodes);
            return view;
          }),
        );
        this.connectAnchors();
        onCleanup(() => views.forEach((view) => view.destroy()));
      },
    });
  }

  private connectAnchors(): void {
    const location = this.document.defaultView?.location;
    if (!location) return;

    // Keep fragment links on this demo even though the app declares <base href="/">.
    for (const link of this.host.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) {
      link.href = `${location.pathname}${location.search}${link.getAttribute('href')}`;
    }

    const fragment = location.hash.slice(1);
    if (!fragment) return;
    const target = Array.from(this.host.querySelectorAll<HTMLElement>('[id]')).find(
      ({ id }) => encodeURIComponent(id) === fragment,
    );
    target?.scrollIntoView?.();
  }
}
