import { describe, expect, it } from 'vitest';

import { dragCursor, rowCursor } from './cursors';

describe('drag cursors', () => {
    it('uses pointer for clickable rows and move for reorder-only rows without handles', () => {
        expect(rowCursor(true, false)).toBe('pointer');
        expect(rowCursor(true, true)).toBe('pointer');
        expect(rowCursor(false, false)).toBe('move');
        expect(rowCursor(false, true)).toBe('default');
    });

    it('shows grabbing over a valid drop zone', () => {
        expect(dragCursor(true)).toBe('grabbing');
    });

    it('shows no-drop over an invalid zone or outside the list', () => {
        expect(dragCursor(false)).toBe('no-drop');
    });
});
