import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DOCUMENT, inject, signal } from '@angular/core';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqButtonToggleModule } from '@koobiq/components/button-toggle';
import { KbqMarkdown } from '@koobiq/components/markdown';
import { KbqScrollbarModule } from '@koobiq/components/scrollbar';
import { KbqToggleModule } from '@koobiq/components/toggle';

import { DRAG_DURATION_REDUCTION } from './engine/motion';
import { TreeComparison } from './engine/tree-comparison';
import { TreeList } from './engine/tree-list';
import { Dock } from './examples/dock';
import { PhotoGrid } from './examples/photo-grid';
import { type InsideDropPosition, type TreeNode, figmaTree, findNode } from './models/tree-model';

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
        locked.label = 'Заблокирован';
    }
    const strict = findNode(tree, '2.1');
    if (strict) {
        strict.blockInside = true;
        strict.label = 'Вставка запрещена';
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

@Component({
    selector: 'tree-drag-reorder-demo',
    imports: [
        Dock, KbqButtonModule, KbqButtonToggleModule, KbqMarkdown, KbqScrollbarModule, KbqToggleModule,
        NgTemplateOutlet, PhotoGrid, TreeComparison, TreeList
    ],
    templateUrl: './tree-drag-reorder.demo.html',
    styleUrl: './tree-drag-reorder.demo.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { '[style.--drag-duration-reduction]': 'durationReduction' }
})
export class TreeDragReorderDemo {
    protected readonly durationReduction = `${DRAG_DURATION_REDUCTION}ms`;
    private readonly pageUrl = inject(DOCUMENT).location.href.split('#')[0];
    protected readonly contentsText = [
        `1. [Индикатор вставки или живая перестановка](<${this.pageUrl}#compare-title>)`,
        `2. [Сценарии из спецификации дерева](<${this.pageUrl}#tree-examples-title>)`,
        `3. [Другие интерактивные примеры](<${this.pageUrl}#dnd-examples-title>)`,
        `4. [Курсоры, отмена и движение](<${this.pageUrl}#reference-title>)`
    ].join('\n');
    protected readonly highlightDropZones = signal(false);
    protected readonly insideDropPosition = signal<InsideDropPosition>('first');
    protected readonly placementNodes: TreeNode[] = [
        {
            id: 'documents',
            label: 'Документы',
            children: [
                { id: 'archive', label: 'Архив', children: [] },
                { id: 'meetings', label: 'Встречи', children: [] },
                { id: 'schedules', label: 'Графики', children: [] },
                { id: 'contracts', label: 'Договоры', children: [] },
                { id: 'reports', label: 'Отчеты', children: [] },
                { id: 'plans', label: 'Планы', children: [] },
                { id: 'drafts', label: 'Черновики', children: [] }
            ]
        },
        { id: 'notes', label: 'Заметки', children: [] }
    ];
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
    protected readonly treeVariants = [
        { mode: 'indicator', label: 'Индикатор вставки' },
        { mode: 'live', label: 'Живая перестановка' }
    ] as const;

    protected readonly copy = {
        compareLead:
            'Оба дерева начинаются с одного набора строк Item 1 … Item 2.1.2. В первом примере до отпускания меняется только индикатор, во втором дерево перестраивается на каждом шаге. Попробуйте перенести Item 1.2 в Item 2, а Item 2.1.2 — перед Item 2.1.1.',
        overflowDesc:
            'Плашка превью повторяет текст строки, тянется по содержимому, но ограничена 480 px. Длинный текст обрезается многоточием. У плоского списка линия вставки занимает всю ширину строки. Щелчок строки не выбирает: её единственное действие — перестановка, поэтому курсор `move`.',
        collapsedDesc:
            'Item 2 свёрнут в обоих вариантах. С индикатором узел раскрывается через 500 мс над серединой строки или сразу над шевроном. При живой перестановке, если потянуть Item 1.2 к нижнему краю Item 2 и немного вправо, ветка сразу раскроется и освободит место для вложения. При отмене она снова свернётся.',
        forbiddenDesc:
            'Строку «Заблокирован» нельзя перетащить. При попытке вставки внутрь строки «Вставка запрещена» она подсвечивается красной рамкой, а курсор меняется на `no-drop`. При живой перестановке горизонтальный сдвиг меняет уровень вложенности.',
        groupDesc:
            'При живой перестановке вся видимая ветка следует за курсором, а соседние строки освобождают для нее место.',
        multiDesc:
            'Если потянуть за отмеченную строку, все отмеченные строки переместятся вместе и сохранят порядок. Неотмеченная строка переносится отдельно, даже если ее родитель отмечен. В режиме с индикатором вставки несколько элементов показаны стопкой плашек. На верхней плашке указано их количество без учета потомков. При живой перестановке за курсором следуют сами строки и их видимые потомки.',
        leafDesc:
            'С индикатором вставки лист становится контейнером после сброса на середину строки. При живой перестановке вложенность можно увеличить горизонтальным сдвигом. Например, если перетащить Item 1.2 под Item 1.1.1 и немного вправо, у Item 1.1.1 появится предварительный шеврон.',
        scrollDesc:
            'У верхнего или нижнего края рамки список прокручивается автоматически. Чем ближе курсор к краю, тем выше скорость. Колесо мыши тоже работает во время перетаскивания. С прокруткой обновляется позиция линии вставки или живая перестановка строк.',
        dndLead:
            'Превью, заглушка и курсор — на примерах из второй страницы спецификации: сетка фотографий, док с приложениями и списки с ручкой и без неё.',
        photosDesc:
            'Перетаскиваемый объект как превью хорошо работает при живой перестановке: одна картинка летит миниатюрой 120×90 без бейджа, несколько — стопкой с другой выбранной фотографией позади и счётчиком. Сетка перестраивается по мере движения, а на отпускании превью возвращается в ячейку.',
        photosHint:
            'По умолчанию первые две фотографии выделены синей рамкой. При захвате любой из них обе перемещаются вместе. Клик выделяет одну фотографию, `Cmd`/`Ctrl`+клик переключает отдельные, `Shift`+клик выделяет диапазон. Стрелки перемещают фокус и выделение. `Esc` или клик по пустому месту снимают выделение. Перетаскивание невыделенной фотографии идет без рамки, а после отпускания она становится выбранной.',
        dockGhostDesc:
            'Исходный элемент остаётся на месте и бледнеет, за курсором летит его копия с тенью overlay. Вертикальная синяя линия показывает будущую позицию вставки. Порядок меняется после отпускания. Клик по плитке ничего не открывает, основная задача дока — порядок, поэтому курсор `move`.',
        dockSkeletonDesc:
            'Место перетаскиваемого приложения занимает скелет — плашка `background-contrast-fade` размером 64×64. Она движется вместе с будущей позицией, пока превью следует за курсором.',
        dockEmptyDesc:
            'На прежнем месте не остаётся заглушки: призрак — точная копия плитки, а соседи меняются местами прямо во время перетаскивания. Незанятое место остаётся только под будущую позицию.',
        cursorsDesc:
            'До захвата курсор `pointer` показывает, что строку можно выбрать кликом, а `grab` обозначает ручку перетаскивания мышью. Во время переноса появляется `grabbing`, за пределами допустимой зоны — `no-drop`.',
        cursorNote:
            'Во всех примерах захваченный элемент перемещается с курсором `grabbing`. Если отпустить его над зоной с курсором `no-drop`, он вернётся на исходное место.',
        cancelList:
            '- Отменить перетаскивание можно клавишей `Esc` или отпусканием за пределами списка.\n- Отменённый призрак анимировано возвращается на место по кривой `--kbq-easing-exit`.\n- После отпускания фокус возвращается на перемещённую строку, а `aria-live` сообщает новый уровень и позицию.\n- Кнопка отмены откатывает последнее перемещение в рамке примера.\n- Если элементы не переносятся между частями экрана, зону перетаскивания ограничивают габаритами списка.',
        motionNote: 'При `prefers-reduced-motion` переходы и возврат призрака отключаются.',
        koobiqNote:
            'В `kbq-list-selection` уже есть `[draggable]`, `[dragPreview]`, `[dragCursor]`, индикатор вставки и событие `(dropped)` — на этом построены примеры `list-draggable`, `list-draggable-connected` и `list-draggable-handle`. Tree List в демо повторяет тот же язык: строки 32 px, скругление 8 px, тень превью `--kbq-shadow-popup` или `--kbq-shadow-card`, линия вставки `--kbq-states-line-focus-theme`, запрет на `--kbq-line-error`.'
    };

    protected readonly cardText = {
        overflow: markdownCard('Максимальная ширина превью', this.copy.overflowDesc),
        collapsed: markdownCard('Другой родитель и свёрнутый узел', this.copy.collapsedDesc),
        placement: markdownCard(
            'Позиция при вставке внутрь узла',
            'При сбросе на середину строки выбирается родитель, а позицию определяет правило. **В начало** и **В конец** добавляют элемент с соответствующего края. **По алфавиту** упорядочивает дочерние элементы по названию.',
            'Если видна линия между строками, элемент встанет на указанное место. Для сравнения правил можно перетащить «Заметки» на середину строки «Документы».'
        ),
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
            meaning: 'Элемент можно выбрать или открыть кликом.'
        },
        {
            cursor: 'grab',
            when: 'Перед захватом',
            meaning: 'Элемент можно захватить за ручку перетаскивания.'
        },
        {
            cursor: 'move',
            when: 'Перед захватом',
            meaning: 'Элемент можно переставить, потянув за его поверхность.'
        },
        {
            cursor: 'grabbing',
            when: 'Во время перетаскивания',
            meaning: 'Элемент захвачен и находится в допустимой зоне сброса.'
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
        { token: '--kbq-duration-s', value: '50 мс', role: 'Отклик: наведение, выбор, затухание превью.' },
        { token: '--kbq-duration-l', value: '100 мс', role: 'Плашка превью, линия вставки, раскрытие ветки.' },
        { token: '--kbq-duration-xl', value: '150 мс', role: 'Перестановка строк и возврат превью при отмене.' },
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
        '| Токен | Значение в демо | Где используется |',
        '| --- | --- | --- |',
        ...this.motionRows.map((row) => `| \`${row.token}\` | ${row.value} | ${row.role} |`),
        '',
        this.copy.motionNote,
        '',
        '### Связь с Koobiq',
        '',
        this.copy.koobiqNote,
        '',
        '### Клавиши и сочетания',
        '',
        '| Клавиши | Где действуют | Действие |',
        '| --- | --- | --- |',
        '| Esc | Во время перетаскивания | Отменяет перенос |',
        '| Esc | Фотосетка вне перетаскивания | Снимает выделение |',
        '| ↑ или ↓ | Список и дерево | Переводят фокус на предыдущую или следующую видимую строку |',
        '| → | Дерево | Раскрывает ветку или переводит фокус на первый дочерний узел |',
        '| ← | Дерево | Сворачивает ветку или переводит фокус на родительский узел |',
        '| Home или End | Список и дерево | Переводят фокус на первую или последнюю видимую строку |',
        '| Пробел | Список и дерево с выбором | Выбирает строку или меняет состояние ее флажка |',
        '| Enter | Список и дерево | Раскрывает или сворачивает ветку. Если у строки нет потомков и доступен выбор, выбирает строку |',
        '| ←, ↑, →, ↓ | Фотосетка | Выбирают соседнюю фотографию и переводят на нее фокус |',
        '| Home или End | Фотосетка | Выбирают первую или последнюю фотографию и переводят на нее фокус |',
        '| Пробел или Enter | Фотосетка | Выбирают фотографию в фокусе |',
        '| Shift при нажатии мышью | Фотосетка | Выбирает диапазон фотографий |',
        '| Cmd или Ctrl при нажатии мышью | Фотосетка | Добавляет фотографию к выделению или убирает из него |'
    ].join('\n');
}
