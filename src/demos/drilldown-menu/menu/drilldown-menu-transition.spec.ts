import { DrilldownTransition } from './drilldown-menu-transition';

describe('drilldown transitions', () => {
  it.each([
    ['forward', -8],
    ['back', 8],
  ] as const)('crossfades with a short directional slide when going %s', (direction, offset) => {
    const transition = new DrilldownTransition();
    const from = document.createElement('section');
    const to = document.createElement('section');
    to.hidden = true;
    const request = {
      from,
      to,
      direction,
      mode: 'side-by-side' as const,
      targetWidth: 320,
      disabled: false,
      settled: vi.fn(),
    };
    try {
      transition.run(request);
      expect(from.hidden).toBe(false);
      expect(from.style.transform).toBe(`translateX(${offset}px)`);
      expect(from.style.opacity).toBe('0');
      expect(from.style.filter).toBe('blur(3px)');
      expect(to.style.opacity).toBe('1');
      expect(to.style.filter).toBe('blur(0px)');
      transition.finish();
      expect(from.hidden).toBe(true);
      expect(to.hidden).toBe(false);
    } finally {
      transition.destroy();
    }
  });

  it('switches screens without waiting when motion is disabled', () => {
    const transition = new DrilldownTransition();
    const from = document.createElement('section');
    const to = document.createElement('section');
    const settled = vi.fn();
    transition.run({
      from,
      to,
      direction: 'forward',
      mode: 'slide',
      targetWidth: 360,
      disabled: true,
      settled,
    });
    expect(to.hidden).toBe(false);
    expect(from.hidden).toBe(true);
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it('reverses an unfinished transition without an obsolete cleanup hiding the target', () => {
    vi.useFakeTimers();
    const transition = new DrilldownTransition();
    const a = document.createElement('section');
    const b = document.createElement('section');
    b.hidden = true;
    const oldSettled = vi.fn();
    const settled = vi.fn();
    transition.run({
      from: a,
      to: b,
      direction: 'forward',
      mode: 'slide',
      targetWidth: 320,
      disabled: false,
      settled: oldSettled,
    });
    transition.run({
      from: b,
      to: a,
      direction: 'back',
      mode: 'slide',
      targetWidth: 360,
      disabled: false,
      settled,
    });
    vi.runAllTimers();
    expect(a.hidden).toBe(false);
    expect(b.hidden).toBe(true);
    expect(oldSettled).not.toHaveBeenCalled();
    expect(settled).toHaveBeenCalledTimes(1);
    transition.destroy();
    vi.useRealTimers();
  });
});
