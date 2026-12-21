# Non-modal window Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Добавить в каталог песочницу с одним открытым окном и тремя способами открыть дополнительные окна.

**Architecture:** `NonModalWindowDemo` хранит список окон с постоянными идентификаторами и порядком наложения. Каждый `DemoWindow` управляет своим содержимым и положением внутри фиксированной области, пропускающей события на страницу.

**Tech Stack:** Angular 21, Angular CDK DragDrop, Koobiq 21, Vitest.

**Spec:** [Немодальное окно](../specs/2026-12-21-non-modal-window-design.md)

## Global Constraints

Изоляция в `src/demos/non-modal-window/`. Без новых зависимостей, затемнения, ловушки фокуса и глобальных стилей. Тема и сброс из оболочки.

## Review Focus

- Две формы сохраняют разный ввод при смене активного окна.
- Escape на странице не закрывает окна.
- После перетаскивания и прокрутки положение сохраняется.
- При сужении экрана крестик остаётся доступен.
- Прокрутка длинного текста оставляет заголовок и кнопки на месте.

---

### Task 1: Песочница и окна

**Files:** Создать `src/demos/non-modal-window/non-modal-window.demo.{ts,html,scss}`, `src/demos/non-modal-window/demo-window.{ts,html,scss}`, `src/demos/non-modal-window/non-modal-window.demo.spec.ts`. Обновить `src/demos/demos.registry.ts`.

**Interfaces:** `NonModalWindowDemo.open(kind: 'simple' | 'form' | 'long')`, `activate(id: number)`, `close(id: number)`. Компонент `DemoWindow` принимает идентификатор и вид окна, сообщает об активации и закрытии.

- [ ] Написать тесты TestBed. Проверить `expect(dialogs()).toHaveLength(1)` при загрузке, три окна после открытия двух форм, независимость полей при активации, закрытие по крестику и Escape в окне. Проверить, что счётчик меняется и Escape на фоне оставляет окна открытыми.
- [ ] Запустить `npm test -- --watch=false --include='src/demos/non-modal-window/*.spec.ts'` и проверить ошибку отсутствующего компонента.
- [ ] Реализовать три примера из спецификации, кнопки и прокручиваемую страницу. Для окон использовать `role="dialog"`, токены Modal, `cdkDragHandle` на заголовке, границы экрана и порядок через z-index без перестановки DOM. Зарегистрировать `non-modal-window`.
- [ ] Повторить тесты до успешного результата. Запустить `npm run build` и `npm run test:scripts`.
- [ ] Запустить `npm start`. В браузере в обеих темах проверить перетаскивание и неизменность координат при прокрутке, доступность крестика при уменьшении экрана, прокрутку тела длинного окна, Tab и сброс.
- [ ] Зафиксировать файлы демо и реестра командой `git commit -m "feat: add non-modal window demo" -- src/demos/non-modal-window src/demos/demos.registry.ts` после добавления этих путей в индекс.
