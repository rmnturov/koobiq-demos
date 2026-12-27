export type RowCursor = 'pointer' | 'move' | 'default';
export type DragCursor = 'grabbing' | 'no-drop';

/**
 * Cursor of a row before the drag starts.
 * A clickable row keeps `pointer`; a reorder-only list without a handle uses `move`.
 */
export function rowCursor(selectable: boolean, hasHandle: boolean): RowCursor {
    if (selectable) return 'pointer';
    return hasHandle ? 'default' : 'move';
}

export function dragCursor(validZone: boolean): DragCursor {
    return validZone ? 'grabbing' : 'no-drop';
}
