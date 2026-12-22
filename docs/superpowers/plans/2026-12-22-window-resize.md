# Window Resize Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a demo with the same corner and four-side resize modes for a nonmodal window, modal and anchored popover.

**Architecture:** Keep sizing and pointer capture in a shared Angular component. The existing window bounds position the nonmodal example, a modal dialog provides the modal layer, and an inline anchor positions the popover.

**Tech Stack:** Angular 21, Koobiq, Pointer Events, native dialog.

**Spec:** [Изменение размера окон](../specs/2026-12-22-window-resize-design.md)

## Global Constraints

- Catalog and page copy describe resize only.
- The corner mode uses the lower-right corner. The sides mode uses all four sides.
- The popover scrolls with the trigger after resizing.

## Review Focus

- Opposite edges keep their initial coordinates when the top or left side moves.
- A gesture clamps at the size limits and can reverse direction.
- Releasing or canceling the pointer ends resizing even outside the grab area.
- A mode change preserves dimensions and works in an open modal.
- A resized popover and its trigger move the same distance when the page scrolls.

### Task 1. Shared resizing surface

- [x] Create `resize-geometry.ts` with `resizeFrom(start, edge, dx, dy, viewport)`. Cover the five directions, bounds and minimum dimensions in `resize-geometry.spec.ts`.
- [x] Implement `ResizeWindow` with mode and title inputs, a close output, scrollable content, and pointer capture on the grip. Add the resize cursors and the three-stroke corner mark.
- [x] Run the geometry tests.

### Task 2. Open all three examples

- [x] Implement `WindowResizeDemo` with the shared mode and the three launchers. Let the nonmodal window reuse `WindowBounds` and keep the popover anchor in the page layout.
- [x] Register `window-resize` in the catalog and package the shared source in the downloadable demo.
- [x] Build and run the registry tests. The baseline Markdown title assertion fails because the entry is named «Markdown-стили».
- [x] Verify all five directions, modal mode switching, pointer release and popover scrolling in a browser. Leave the dev server running.
