import { TestBed } from '@angular/core/testing';
import { ListDrilldownDemo } from './list-drilldown.demo';

describe('List drilldown', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      })),
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function mockViewport(element: HTMLElement, top: number, height: number, contentHeight: number) {
    vi.spyOn(element, 'clientHeight', 'get').mockReturnValue(height);
    vi.spyOn(element, 'scrollHeight', 'get').mockReturnValue(contentHeight);
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, top, 280, height));
  }

  async function setup() {
    const fixture = TestBed.createComponent(ListDrilldownDemo);
    const host = fixture.nativeElement as HTMLElement;
    const sync = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await sync();
    const list = host.querySelector('demo-drilldown-list')!;
    const current = () => list.querySelector<HTMLElement>('.screen:not([inert])')!;
    const clickWithMouse = async (target: HTMLElement) => {
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      await sync();
    };
    const open = (id: string) =>
      clickWithMouse(current().querySelector<HTMLElement>(`[data-entry="${id}"]`)!);
    return { host, list, sync, current, open, clickWithMouse };
  }

  it('navigates two levels and restores the parent scroll position and opener focus', async () => {
    const { list, current, open, clickWithMouse } = await setup();
    const root = current();
    root.scrollTop = 90;
    await open('authorization');
    const parent = current();
    const items = parent.querySelector<HTMLElement>('.items-viewport')!;
    items.scrollTop = 64;
    await open('vpn');
    expect(current().dataset['screen']).toBe('vpn');
    expect(document.activeElement).toBe(current().querySelector('[data-entry]'));
    expect(current().querySelector('kbq-list-selection')!.classList).toContain('cdk-mouse-focused');
    expect(parent.hidden).toBe(true);
    expect(root.hidden).toBe(true);

    await clickWithMouse(current().querySelector<HTMLButtonElement>('.back-row')!);
    expect(current()).toBe(parent);
    expect(items.scrollTop).toBe(64);
    expect(document.activeElement).toBe(parent.querySelector('[data-entry="vpn"]'));
    expect(parent.querySelector('kbq-list-selection')!.classList).toContain('cdk-mouse-focused');

    await clickWithMouse(parent.querySelector<HTMLButtonElement>('.back-row')!);
    expect(current()).toBe(root);
    expect(root.scrollTop).toBe(90);
    expect(document.activeElement).toBe(root.querySelector('[data-entry="authorization"]'));
    expect(document.activeElement?.getAttribute('aria-selected')).toBe('false');
    expect(root.querySelector('[aria-selected="true"]')).toBe(root.querySelector('[data-entry]'));
    expect(list.querySelectorAll('.screen')).toHaveLength(1);
  });

  it('opens a section with ArrowRight and returns with Escape without changing the details', async () => {
    const { host, sync, current } = await setup();
    const previous = current().querySelectorAll<HTMLElement>('[data-entry]')[3];
    previous.click();
    previous.focus();
    await sync();
    const selectedIncident = host.querySelector('.incident-id')!.textContent;
    const opener = current().querySelector<HTMLElement>('[data-entry="authorization"]')!;
    previous.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        keyCode: 40,
        bubbles: true,
        cancelable: true,
      }),
    );
    await sync();
    expect(document.activeElement).toBe(opener);
    expect(opener.getAttribute('aria-selected')).toBe('false');
    expect(previous.getAttribute('aria-selected')).toBe('true');
    opener.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        cancelable: true,
      }),
    );
    await sync();
    expect(current().dataset['screen']).toBe('authorization');
    expect(document.activeElement).toBe(current().querySelector('[data-entry]'));
    expect(current().querySelector('kbq-list-selection')!.classList).toContain(
      'cdk-keyboard-focused',
    );
    expect(host.querySelector('.incident-id')!.textContent).toBe(selectedIncident);
    current().dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    );
    await sync();
    expect(current().dataset['screen']).toBe('root');
    expect(document.activeElement).toBe(opener);
    expect(current().querySelector('kbq-list-selection')!.classList).toContain(
      'cdk-keyboard-focused',
    );
  });

  it.each([
    { pageScroll: 195, expectedScroll: 106 },
    { pageScroll: 60, expectedScroll: 60 },
  ])(
    'reveals the focused incident in the page viewport only when needed ($pageScroll)',
    async ({ pageScroll, expectedScroll }) => {
      const { host, sync, current } = await setup();
      const page = document.createElement('kbq-scrollbar');
      host.before(page);
      page.append(host);
      mockViewport(page, 56, 640, 2000);
      const opener = current().querySelector<HTMLElement>('[data-entry="authorization"]')!;
      try {
        const getBounds = HTMLElement.prototype.getBoundingClientRect;
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
          this: HTMLElement,
        ) {
          return this.matches('[data-screen="authorization"] [data-entry]')
            ? new DOMRect(0, 210 - page.scrollTop, 280, 32)
            : getBounds.call(this);
        });
        opener.focus();
        page.scrollTop = pageScroll;
        opener.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
        );
        await sync();

        expect(current().dataset['screen']).toBe('authorization');
        expect(document.activeElement).toBe(current().querySelector('[data-entry]'));
        expect(page.scrollTop).toBe(expectedScroll);
      } finally {
        page.replaceWith(host);
      }
    },
  );

  it('reveals the focused opener when pinning changes while a child section is open', async () => {
    const { host, sync, current, open } = await setup();
    const pin = host.querySelector<HTMLInputElement>('kbq-toggle input')!;
    pin.click();
    await sync();
    await open('authorization');

    const parent = current();
    const items = parent.querySelector<HTMLElement>('.items-viewport')!;
    const opener = parent.querySelector<HTMLElement>('[data-entry="vpn"]')!;
    mockViewport(items, 100, 160, 800);
    vi.spyOn(opener, 'getBoundingClientRect').mockImplementation(
      () => new DOMRect(0, 100 + 96 - items.scrollTop, 280, 32),
    );
    parent.scrollTop = 137;
    await open('vpn');

    pin.click();
    await sync();
    current().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sync();

    expect(current()).toBe(parent);
    expect(parent.classList.contains('sticky')).toBe(true);
    expect(document.activeElement).toBe(opener);
    expect(items.scrollTop).toBe(96);
  });

  it('keeps the selection on the record shown in details and marks its parent section', async () => {
    const { host, sync, current, open, clickWithMouse } = await setup();
    const root = current();
    const [initial, rootIncident] = root.querySelectorAll<HTMLElement>('[data-entry]');
    const displayedIncident = () => host.querySelector('.incident-id')!.textContent?.trim();
    expect(root.querySelector('[aria-selected="true"]')).toBe(initial);
    expect(displayedIncident()).toBe(initial.dataset['entry']);
    await clickWithMouse(rootIncident);
    expect(root.querySelector('[aria-selected="true"]')).toBe(rootIncident);
    expect(displayedIncident()).toBe(rootIncident.dataset['entry']);

    await open('endpoints');
    const [first, option] = current().querySelectorAll<HTMLElement>('[data-entry]');
    first.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        keyCode: 40,
        bubbles: true,
        cancelable: true,
      }),
    );
    await sync();
    expect(document.activeElement).toBe(option);
    expect(current().querySelector('[aria-selected="true"]')).toBeNull();

    await clickWithMouse(option);
    expect(displayedIncident()).toBe(option.dataset['entry']);
    expect(option.getAttribute('aria-selected')).toBe('true');

    await clickWithMouse(current().querySelector<HTMLButtonElement>('.back-row')!);
    expect(current()).toBe(root);
    expect(root.querySelector('[aria-selected="true"]')).toBeNull();
    expect(displayedIncident()).toBe(option.dataset['entry']);
    const opener = root.querySelector('[data-entry="endpoints"]')!;
    expect(document.activeElement).toBe(opener);
    expect(opener.querySelector('.section-selection-marker')).not.toBeNull();

    await open('endpoints');
    expect(current().querySelector<HTMLElement>('[aria-selected="true"]')?.dataset['entry']).toBe(
      option.dataset['entry'],
    );
    expect(document.activeElement).toBe(current().querySelector('[aria-selected="true"]'));

    await clickWithMouse(current().querySelector<HTMLButtonElement>('.back-row')!);
    await clickWithMouse(rootIncident);
    expect(root.querySelector('[aria-selected="true"]')).toBe(rootIncident);
    expect(root.querySelector('.section-selection-marker')).toBeNull();
  });

  it('returns focus to the resource section without selecting it', async () => {
    const { host, clickWithMouse } = await setup();
    const resources = host.querySelector('.resource-preview')!;
    const reports = resources.querySelector<HTMLElement>('[data-entry="reports"]')!;

    await clickWithMouse(reports);
    const nested = resources.querySelector('[data-screen="reports"]:not([inert])')!;
    await clickWithMouse(nested.querySelector<HTMLButtonElement>('.back-row')!);

    expect(document.activeElement).toBe(reports);
    expect(reports.getAttribute('aria-selected')).toBe('false');
    expect(resources.querySelector('[aria-selected="true"]')).toBeNull();
  });

  it.each([
    { rowTop: 820, expectedScroll: 204 },
    { rowTop: 620, expectedScroll: 0 },
  ])(
    'reveals the first item on entry without a selection ($rowTop)',
    async ({ rowTop, expectedScroll }) => {
      const { host, sync } = await setup();
      const page = document.createElement('kbq-scrollbar');
      host.before(page);
      page.append(host);
      mockViewport(page, 56, 640, 2000);
      const resources = host.querySelector('.resource-preview')!;
      const devices = resources.querySelector<HTMLElement>('[data-entry="devices"]')!;
      try {
        const getBounds = HTMLElement.prototype.getBoundingClientRect;
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
          this: HTMLElement,
        ) {
          return this.matches('[data-screen="devices"] [data-entry="workstations"]')
            ? new DOMRect(0, rowTop - page.scrollTop, 280, 32)
            : getBounds.call(this);
        });
        devices.focus();
        devices.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
        );
        await sync();

        const firstOption = resources.querySelector('[data-screen="devices"] [data-entry]');
        expect(firstOption?.getAttribute('data-entry')).toBe('workstations');
        expect(document.activeElement).toBe(firstOption);
        expect(resources.querySelector('[aria-selected="true"]')).toBeNull();
        expect(page.scrollTop).toBe(expectedScroll);
      } finally {
        page.replaceWith(host);
      }
    },
  );

  it('scrolls the page to the selected item when reopening a list that fits its content', async () => {
    const { host, clickWithMouse } = await setup();
    const page = document.createElement('kbq-scrollbar');
    host.before(page);
    page.append(host);
    mockViewport(page, 56, 640, 2000);
    const resources = host.querySelector('.resource-preview')!;
    const devices = resources.querySelector<HTMLElement>('[data-entry="devices"]')!;
    try {
      await clickWithMouse(devices);
      const workstations = resources.querySelector<HTMLElement>('[data-entry="workstations"]')!;
      await clickWithMouse(workstations);
      const option = resources.querySelector<HTMLElement>(
        '[data-screen="workstations"] [data-entry="item-7"]',
      )!;
      await clickWithMouse(option);
      await clickWithMouse(
        resources.querySelector<HTMLButtonElement>('.screen:not([inert]) .back-row')!,
      );

      const getBounds = HTMLElement.prototype.getBoundingClientRect;
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.matches('[data-screen="workstations"] [data-entry="item-7"]')
          ? new DOMRect(0, 820 - page.scrollTop, 280, 32)
          : getBounds.call(this);
      });
      await clickWithMouse(workstations);

      expect(document.activeElement?.textContent?.trim()).toBe('Резерв');
      expect(document.activeElement?.getAttribute('aria-selected')).toBe('true');
      expect(page.scrollTop).toBe(204);
    } finally {
      page.replaceWith(host);
    }
  });

  it('switches header pinning and background while inside a nested section', async () => {
    const { host, sync, current, open, clickWithMouse } = await setup();
    await open('authorization');
    const third = host.querySelector('.preview.without-dividers')!;
    await clickWithMouse(third.querySelector<HTMLElement>('[data-entry]')!);
    const thirdScreen = third.querySelector('.screen:not([inert])')!;
    const toggles = host.querySelectorAll<HTMLInputElement>('kbq-toggle input');
    expect(current().classList.contains('sticky')).toBe(true);
    expect(thirdScreen.classList.contains('sticky')).toBe(true);
    toggles[0].click();
    await sync();
    expect(current().classList.contains('sticky')).toBe(false);
    expect(thirdScreen.classList.contains('sticky')).toBe(false);
    toggles[1].click();
    await sync();
    expect(host.querySelector('.preview')!.classList.contains('colorful')).toBe(true);
    toggles[0].click();
    await sync();
    expect(current().classList.contains('sticky')).toBe(true);
    expect(thirdScreen.classList.contains('sticky')).toBe(true);
  });
});
