import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqMarkdown } from '@koobiq/components/markdown';
import { KbqScrollbarModule } from '@koobiq/components/scrollbar';

import { TreeList } from './engine/tree-list';
import { Dock } from './examples/dock';
import { PhotoGrid } from './examples/photo-grid';
import { type TreeNode, figmaTree, findNode } from './models/tree-model';

function markdownCard(title: string, ...blocks: string[]): string {
    return [`### ${title}`, ...blocks].join('\n\n');
}

function cloneTree(nodes: readonly TreeNode[]): TreeNode[] {
    return nodes.map((node) => ({ ...node, children: cloneTree(node.children) }));
}

function overflowTree(): TreeNode[] {
    const labels = [
        'Item 1',
        'Item 2',
        'Item 3',
        'Item 4. Drag Preview — длинная строка, которая показывает, как превью тянется по ширине и обрезается на 480 px',
        'Item 5',
        'Item 6'
    ];
    return labels.map((label, index) => ({ id: String(index + 1), label, children: [] }));
}

function collapsedTree(): TreeNode[] {
    const tree = figmaTree();
    const item2 = findNode(tree, '2');
    if (item2) item2.collapsed = true;
    return tree;
}

function forbiddenTree(): TreeNode[] {
    const tree = figmaTree();
    const locked = findNode(tree, '1.1.3');
    if (locked) {
        locked.draggable = false;
        locked.locked = true;
        locked.note = 'Заблокирован';
    }
    const strict = findNode(tree, '2.1');
    if (strict) {
        strict.blockInside = true;
        strict.note = 'Не принимает вложенные';
    }
    return tree;
}

function multiTree(): TreeNode[] {
    return [
        {
            id: '1',
            label: 'Item 1',
            children: [
                { id: '1.1', label: 'Item 1.1', children: [] },
                { id: '1.2', label: 'Item 1.2', children: [], checked: true }
            ]
        },
        {
            id: '2',
            label: 'Item 2',
            children: [
                {
                    id: '2.1',
                    label: 'Item 2.1',
                    checked: true,
                    children: [
                        { id: '2.1.1', label: 'Item 2.1.1', children: [] },
                        { id: '2.1.2', label: 'Item 2.1.2', children: [] }
                    ]
                }
            ]
        },
        { id: '3', label: 'Item 3', children: [], checked: true },
        { id: '4', label: 'Item 4', children: [] },
        { id: '5', label: 'Item 5', children: [] },
        { id: '6', label: 'Item 6', children: [] },
        { id: '7', label: 'Item 7', children: [] }
    ];
}

function scrollTree(): TreeNode[] {
    return Array.from({ length: 18 }, (_, index) => ({
        id: String(index + 1),
        label: `Item ${index + 1}`,
        children: []
    }));
}

function peopleTree(): TreeNode[] {
    const names = [
        'Dexter Morgan',
        'Debra Morgan',
        'Angel Batista',
        'Lila Tournay',
        'James Doakes',
        'Frank Lundy',
        'Miguel Prado',
        'Rita Bennett',
        'Hannah McKay'
    ];
    return names.map((label, index) => ({ id: String(index + 1), label, children: [] }));
}

function handleTree(): TreeNode[] {
    return Array.from({ length: 11 }, (_, index) => ({
        id: String(index + 1),
        label: `Item ${index + 1}`,
        children: [],
        draggable: index !== 10
    }));
}

@Component({
    selector: 'tree-drag-reorder-demo',
    imports: [Dock, KbqButtonModule, KbqMarkdown, KbqScrollbarModule, NgTemplateOutlet, PhotoGrid, TreeList],
    templateUrl: './tree-drag-reorder.demo.html',
    styleUrl: './tree-drag-reorder.demo.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class TreeDragReorderDemo {
    protected readonly compareLeft = cloneTree(figmaTree());
    protected readonly compareRight = cloneTree(figmaTree());
    protected readonly overflowNodes = overflowTree();
    protected readonly collapsedNodes = collapsedTree();
    protected readonly forbiddenNodes = forbiddenTree();
    protected readonly groupNodes = cloneTree(figmaTree());
    protected readonly multiNodes = multiTree();
    protected readonly leafNodes = cloneTree(figmaTree());
    protected readonly scrollNodes = scrollTree();
    protected readonly peopleNodes = peopleTree();
    protected readonly handleNodes = handleTree();

    protected readonly copy = {
        heroLead:
            'Одно дерево и два способа переставить строку: как в Atlassian Pragmatic drag and drop — список ждёт отпускания и показывает линию вставки, и как в Vercel UI SDK — строки перестраиваются прямо под курсором. Дизайн и сценарии взяты из спецификации Koobiq.\n\n- строка 32 px\n- отступ 12 px на уровень\n- раскрытие свёрнутого узла через 500 мс\n- `Esc` отменяет перетаскивание\n- фокус возвращается на перемещённую строку',
        compareLead:
            'Оба дерева начинаются с одного набора строк Item 1 … Item 2.1.2. В первом примере до отпускания меняется только индикатор, во втором дерево перестраивается на каждом шаге. Попробуйте перенести Item 1.2 в Item 2, а Item 2.1.2 — перед Item 2.1.1.',
        treeLead:
            'Строки можно перемещать мышью. На сенсорном экране за ручку перемещают строку, а свайпом по тексту прокручивают список. Клавиша `Esc` отменяет перетаскивание.\n\nСтрелки ↑ и ↓ переводят фокус между строками, → и ← раскрывают и сворачивают ветки. `Home` и `End` переводят фокус на первую и последнюю видимую строку. Если доступен выбор, пробел выбирает строку или переключает флажок.',
        overflowDesc:
            'Плашка превью повторяет текст строки, тянется по содержимому, но ограничена 480 px. Длинный текст обрезается многоточием. У плоского списка линия вставки занимает всю ширину строки. Щелчок строки не выбирает: её единственное действие — перестановка, поэтому курсор `move`.',
        collapsedDesc:
            'Item 2 свёрнут. Наведите на середину строки — она подсветится и рамка замигает, как у папки в Finder, а через 500 мс узел раскроется, не прерывая перетаскивание. Наведение на стрелку раскрывает его сразу. Отпускание на контейнере кладёт элемент первым потомком.',
        forbiddenDesc:
            'Item 1.1.3 заблокирован — его нельзя взять. В Item 2.1 нельзя вложить: при наведении на середину появляется красная рамка и курсор `no-drop`. Родителя нельзя бросить в собственного потомка — циклические зависимости запрещены.',
        groupDesc:
            'Потяните Item 1.1 — всё поддерево с Item 1.1.1–1.1.3 переезжает целиком, а раскрытые потомки тоже становятся бледными. Бросок в Item 2 переносит группу первым потомком.',
        multiDesc:
            'Отметьте строки чекбоксами и потяните любую из выбранных: они переносятся вместе, порядок сохраняется. Если выбран родитель, потомки едут с ним. В превью — стопка карточек и число элементов без учёта вложенных.',
        leafDesc:
            'Опциональный режим: бросок в середину листа превращает его в контейнер, а перетаскиваемая строка становится первым потомком. Попробуйте перетащить Item 1.2 на середину Item 1.1.1 — у листа появится стрелка раскрытия.',
        scrollDesc:
            'Подведите строку к верхнему или нижнему краю рамки примера: список начнёт прокручиваться, а ближе к краю — быстрее. Линия вставки остаётся видимой, пока контейнер едет. Колесо мыши тоже работает. Скроллбар — `kbqScrollbar` в режиме `hover`: бегунок появляется при наведении или фокусе, прилеплен к правому краю рамки, а у списка остаются верхний и нижний отступы. Строки не выбираются, поэтому курсор `move`.',
        dndLead:
            'Превью, заглушка и курсор — на примерах из второй страницы спецификации: сетка фотографий, док с приложениями и списки с ручкой и без неё.',
        photosDesc:
            'Перетаскиваемый объект как превью хорошо работает при живой перестановке: одна картинка летит миниатюрой 120×90 без бейджа, несколько — стопкой с повёрнутой копией позади и счётчиком. Сетка перестраивается по мере движения, а на отпускании превью возвращается в ячейку.',
        photosHint:
            'По умолчанию ничего не выбрано. Клик выделяет одну картинку с синей рамкой, `Cmd`/`Ctrl`+клик переключает отдельные, `Shift`+клик выделяет диапазон; стрелки двигают фокус с рамкой. `Esc` или клик по пустому месту снимают выделение. Перетаскивание невыделенной картинки идёт без рамки, а после отпускания она становится выбранной. Курсор `pointer` остаётся основным действием; над недопустимой зоной — `no-drop`.',
        dockGhostDesc:
            'Исходный элемент остаётся на месте и бледнеет, за курсором летит его копия с тенью overlay. Вертикальная синяя линия показывает будущую позицию вставки. Порядок меняется после отпускания. Клик по плитке ничего не открывает, основная задача дока — порядок, поэтому курсор `move`.',
        dockSkeletonDesc:
            'Место перетаскиваемого приложения занимает скелет — плашка `background-contrast-fade` размером 64×64. Она движется вместе с будущей позицией, пока превью следует за курсором.',
        dockEmptyDesc:
            'На прежнем месте не остаётся заглушки: призрак — точная копия плитки, а соседи меняются местами прямо во время перетаскивания. Незанятое место остаётся только под будущую позицию.',
        cursorsDesc:
            'Если клик по строке — основное действие, курсор остаётся `pointer` и во время перетаскивания, и над валидной зоной сброса. Если у строки есть ручка, на ней `grab`, а при захвате — `grabbing` (оно же остаётся над валидной зоной). Над недопустимой зоной или за пределами списка — `no-drop`. Заблокированная ручка у Item 11 не запускает перетаскивание.\n\nВерхний ряд — примеры с живой перестановкой, нижний — те же списки с индикатором вставки: до отпускания строки не меняются, а синяя линия показывает будущую позицию.',
        cursorNote:
            'Валидная зона сброса обычно не меняет курсор: `grabbing` остаётся `grabbing`, `move` — `move`, `pointer` — `pointer`. В этих примерах доступно только перемещение. Копирование и создание ярлыка не поддерживаются. Над недопустимой зоной — `no-drop`: объект вернётся назад.',
        cancelList:
            '- Отменить перетаскивание можно клавишей `Esc` или отпусканием за пределами списка.\n- Отменённый призрак анимировано возвращается на место по кривой `--kbq-easing-exit`.\n- После отпускания фокус возвращается на перемещённую строку, а `aria-live` сообщает новый уровень и позицию.\n- Кнопка «Отменить» в каждом примере откатывает последнее перемещение.\n- Если элементы не переносятся между частями экрана, зону перетаскивания ограничивают габаритами списка.',
        motionNote:
            'Все значения читаются из установленного пакета `@koobiq/design-tokens` 4.3+, поэтому демо автоматически следует теме и обновлениям токенов. При `prefers-reduced-motion` переходы и возврат призрака отключаются.',
        koobiqNote:
            'В `kbq-list-selection` уже есть `[draggable]`, `[dragPreview]`, `[dragCursor]`, индикатор вставки и событие `(dropped)` — на этом построены примеры `list-draggable`, `list-draggable-connected` и `list-draggable-handle`. Tree List в демо повторяет тот же язык: строки 32 px, скругление 8 px, превью на `--kbq-shadow-popup`, линия вставки `--kbq-states-line-focus-theme`, запрет на `--kbq-line-error`.'
    };

    protected readonly compareText = {
        atlassian: markdownCard('Индикатор вставки'),
        vercel: markdownCard('Живая перестановка')
    };

    protected readonly cardText = {
        overflow: markdownCard('Превью не шире 480 px', this.copy.overflowDesc),
        collapsed: markdownCard('Другой родитель и свёрнутый узел', this.copy.collapsedDesc),
        forbidden: markdownCard('Запрет на перемещение и вставку', this.copy.forbiddenDesc),
        group: markdownCard('Групповое перемещение', this.copy.groupDesc),
        multi: markdownCard('Множественное перемещение', this.copy.multiDesc),
        leaf: markdownCard('Лист становится контейнером', this.copy.leafDesc),
        scroll: markdownCard('Прокрутка при перемещении', this.copy.scrollDesc),
        photos: markdownCard('Превью — копия объекта', this.copy.photosDesc, this.copy.photosHint),
        dockGhost: markdownCard('Превью: исходный элемент на месте', this.copy.dockGhostDesc),
        dockSkeleton: markdownCard('Заглушка: скелет', this.copy.dockSkeletonDesc),
        dockEmpty: markdownCard('Пустота: живая перестановка', this.copy.dockEmptyDesc),
        cursors: markdownCard('Курсор: без ручки и с ручкой', this.copy.cursorsDesc)
    };

    protected readonly cursorRows = [
        {
            cursor: 'pointer',
            when: 'Перед захватом',
            meaning: 'Клик, выбор или переход по ссылке — основное действие, перетаскивание второстепенно. Во время перетаскивания и над валидной зоной остаётся pointer.'
        },
        {
            cursor: 'grab',
            when: 'Перед захватом',
            meaning: 'Ручка перетаскивания: этот элемент можно перетягивать.'
        },
        {
            cursor: 'move',
            when: 'Перед захватом',
            meaning: 'Список нельзя нажать, ручки нет, основная цель — выбрать порядок. Во время перетаскивания и над валидной зоной остаётся move.'
        },
        {
            cursor: 'grabbing',
            when: 'Во время перетаскивания',
            meaning: 'Захват начался с ручки grab. Над валидной зоной сброса grabbing остаётся grabbing.'
        },
        {
            cursor: 'all-scroll',
            when: 'Во время перетаскивания',
            meaning: 'Панорамирование или прокрутка перетаскиванием; в macOS выглядит как move.'
        },
        {
            cursor: 'no-drop',
            when: 'Над зоной сброса',
            meaning: 'Недопустимая зона: объект сюда не бросишь, при отпускании он вернётся назад.'
        },
        {
            cursor: 'alias / copy',
            when: 'Над зоной сброса',
            meaning: 'Будет создан ярлык (режим Link) или копия при удержании модификатора.'
        }
    ];

    protected readonly motionRows = [
        { token: '--kbq-duration-s', value: '100 мс', role: 'Отклик: наведение, выбор, затухание превью.' },
        { token: '--kbq-duration-l', value: '150 мс', role: 'Плашка превью, линия вставки, раскрытие ветки.' },
        { token: '--kbq-duration-xl', value: '200 мс', role: 'Перестановка строк и возврат превью при отмене.' },
        { token: '--kbq-easing-normal', value: 'cubic-bezier(0.2, 0, 0.38, 0.9)', role: 'Смена постоянных состояний.' },
        { token: '--kbq-easing-enter', value: 'cubic-bezier(0, 0, 0.38, 0.9)', role: 'Появление элементов.' },
        { token: '--kbq-easing-exit', value: 'cubic-bezier(0.2, 0, 1, 0.9)', role: 'Уход и отмена перетаскивания.' }
    ];

    protected readonly referenceText = [
        '### Курсоры',
        '',
        '| Курсор | Когда | Значение |',
        '| --- | --- | --- |',
        ...this.cursorRows.map((row) => `| \`${row.cursor}\` | ${row.when} | ${row.meaning} |`),
        '',
        this.copy.cursorNote,
        '',
        '### Отмена, фокус и Undo',
        '',
        this.copy.cancelList,
        '',
        '### Токены движения',
        '',
        '| Токен | Значение | Где используется |',
        '| --- | --- | --- |',
        ...this.motionRows.map((row) => `| \`${row.token}\` | ${row.value} | ${row.role} |`),
        '',
        this.copy.motionNote,
        '',
        '### Связь с Koobiq',
        '',
        this.copy.koobiqNote
    ].join('\n');
}
