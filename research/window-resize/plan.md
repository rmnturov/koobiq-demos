# План исследования

Цель — определить зоны захвата и поведение изменения размера свободного окна, модального диалога и поповера с якорем. Платформа — веб. UX общий для Angular и React.

1. Сверить прежние заметки, текущий демо-код и публичные интерфейсы Koobiq.
2. Найти в реестре resize, resizable, window, dialog, popover, popup и splitter. Проверить документацию, API и путь до обработчика для релевантных примеров.
3. Сравнить края, углы, ограничения, управление без перетаскивания и взаимодействие с позиционированием. Отдельная проверка доступности по W3C.
4. Подготовить [отчёт](report.md), [факты](evidence.json) и [бриф](handoff.md). Проверить ссылки между артефактами, подсчёты и границы доказательств.

## Проверка первичной выборки и демо

| Роль | Модель | Результат |
| --- | --- | --- |
| Документация | gpt-6-luna, low | [Руководства Kendo, Syncfusion и PrimeNG](fragments/resize-docs.json) |
| Публичный API | gpt-6-luna, low | [Kendo и Floating UI](fragments/resize-api.json) · UI SDK, записи resize-sdk-001 и resize-sdk-002 |
| Исходники | gpt-6-luna, medium | [PrimeNG и Syncfusion](fragments/resize-code.json) |
| Взаимодействие | gpt-6-luna, low | [Первая попытка в браузере и анализ кода](fragments/resize-interaction.json) · [Уточнение по демо и геометрии](fragments/resize-interaction-native.json) · [Прогон Chromium](fragments/resize-browser.json) · [Край, модальное окно и поповер](fragments/resize-browser-extended.json) · [Прокрутка и Escape во время жеста](fragments/resize-browser-scroll.json) |
| Анализ | gpt-6-luna, medium | Проверены знаменатель выборки и рекомендации по фазам жеста, отказу потребителя и событиям |
| Независимое ревью | gpt-6-luna, medium | Сверены Kendo и Syncfusion, уточнено предложение об отмене, проверена согласованность трёх файлов скилла |

## Проверка дополнительных источников

| Специалист | Модель | Назначение |
| --- | --- | --- |
| Документация и публичный API | gpt-6-luna, low | [DevExtreme Popup, SAP Dialog и Oracle JET](fragments/popup-sources.json). [Уточнение публичного API](fragments/popup-followup.json) и [исходники dxPopover](fragments/devextreme-code.json) |
| Исходники и реализация | gpt-6-luna, medium | [jQuery UI Dialog и Ext JS Window](fragments/window-followup.json). ngxsmk исключён после проверки записи реестра |
| Взаимодействие и демо | gpt-6-luna, low | [react-rnd и interact.js](fragments/visual-sources.json). Попытка прогона jQuery UI прервана таймаутом загрузки |
| Аналитик | gpt-6.2-sol, medium | Пересчитал сопоставимые готовые окна и отделил зависимые реализации |
| Независимый рецензент | gpt-6.2-sol, medium | Уточнил подтверждённые в Core Pack зоны захвата и API якоря, проверил границы вывода о dxPopover |

Карточки специалистов сохранены в fragments/. Факты и выводы сведены в единый пакет.
