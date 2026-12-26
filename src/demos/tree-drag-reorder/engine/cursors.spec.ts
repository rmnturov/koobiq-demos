import { describe, expect, it } from 'vitest';

import { dragCursor, rowCursor } from './cursors';

describe('drag cursors', () => {
    it('uses pointer for clickable rows, grab for handles and move for reorder-only lists', () => {
        expect(rowCursor(true, false)).toBe('pointer');
        expect(rowCursor(true, true)).toBe('pointer');
        expect(rowCursor(false, false)).toBe('move');
        expect(rowCursor(false, true)).toBe('default');
    });

    it('keeps the base cursor over a valid drop zone', () => {
        expect(dragCursor(true, false, true)).toBe('pointer');
        expect(dragCursor(false, false, true)).toBe('move');
        expect(dragCursor(true, true, true)).toBe('grabbing');
        expect(dragCursor(false, true, true)).toBe('grabbing');
    });

    it('shows no-drop over an invalid zone or outside the list', () => {
        expect(dragCursor(true, false, false)).toBe('no-drop');
        expect(dragCursor(false, false, false)).toBe('no-drop');
        expect(dragCursor(true, true, false)).toBe('no-drop');
        expect(dragCursor(false, true, false)).toBe('no-drop');
    });
});
