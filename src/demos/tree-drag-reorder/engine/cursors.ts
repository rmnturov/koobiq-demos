export type RowCursor = 'pointer' | 'move' | 'default';
export type DragCursor = 'pointer' | 'grab' | 'grabbing' | 'move' | 'no-drop';

/**
 * Cursor of a row before the drag starts.
 * A clickable row keeps `pointer`; a reorder-only list without a handle uses `move`.
 */
export function rowCursor(selectable: boolean, hasHandle: boolean): RowCursor {
    if (selectable) return 'pointer';
    return hasHandle ? 'default' : 'move';
}

/**
 * Cursor while dragging. Over a valid drop zone the cursor does not change:
 * pointer stays pointer, move stays move, and a drag from a handle stays grabbing.
 * Over an invalid zone (or outside the list) it becomes no-drop.
 */
export function dragCursor(selectable: boolean, fromHandle: boolean, validZone: boolean): DragCursor {
    if (!validZone) return 'no-drop';
    if (fromHandle) return 'grabbing';
    return selectable ? 'pointer' : 'move';
}
