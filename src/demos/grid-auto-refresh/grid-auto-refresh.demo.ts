import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  computed,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  EnvironmentInjector,
  inject,
  Injector,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import { KbqLuxonDateModule } from '@koobiq/angular-luxon-adapter/adapter';
import { KbqAgGridThemeModule } from '@koobiq/ag-grid-angular-theme';
import {
  KbqActionsPanel,
  KbqActionsPanelModule,
  KbqActionsPanelRef,
} from '@koobiq/components/actions-panel';
import { KbqButtonModule } from '@koobiq/components/button';
import { KbqContentPanelModule } from '@koobiq/components/content-panel';
import { DateFormatter, KbqThemeService } from '@koobiq/components/core';
import { KbqDlModule } from '@koobiq/components/dl';
import { KbqDropdownModule } from '@koobiq/components/dropdown';
import { KbqFilter, KbqFilterBarModule } from '@koobiq/components/filter-bar';
import { KbqMarkdown } from '@koobiq/components/markdown';
import { KbqIconModule } from '@koobiq/components/icon';
import { KbqLink } from '@koobiq/components/link';
import { KbqOverflowItemsModule } from '@koobiq/components/overflow-items';
import { KbqToastService, KbqToastStyle } from '@koobiq/components/toast';
import { KbqToolTipModule } from '@koobiq/components/tooltip';
import { KbqTopBarModule } from '@koobiq/components/top-bar';
import { AgGridAngular } from 'ag-grid-angular';
import {
  AllCommunityModule,
  BodyScrollEvent,
  BodyScrollEndEvent,
  ColDef,
  GridApi,
  GridReadyEvent,
  ModuleRegistry,
  RowSelectionOptions,
  SelectionColumnDef,
  SelectionChangedEvent,
  SortChangedEvent,
  RowClickedEvent,
  RowClassRules,
  PostSortRowsParams,
} from 'ag-grid-community';
import { AutoRefreshController } from './auto-refresh-controller';
import { FILTER_TEMPLATES, IncidentFilters, filterFromQuery } from './incident-filters';
import { IncidentGridContext, IncidentIdCell, IncidentSeverityCell } from './incident-grid-cells';
import {
  DEFAULT_QUERY,
  Incident,
  IncidentSortField,
  SEVERITY_LABELS,
  STATUS_LABELS,
} from './incident-model';
import { IncidentServer } from './incident-server';
import { createDemoToastScope } from './demo-toast-scope';
import { AnimatedNoticeText } from './animated-notice-text';
import { MenuHintGroup, MenuHintRoot, MenuItemHint } from './menu-item-hint';
import { GridTabExit } from './grid-tab-exit';
import {
  DemoScenario,
  GridDemoSettings,
  HIGHLIGHT_DURATIONS,
  HIGHLIGHT_STYLES,
  NOTICE_STYLES,
  REFRESH_INTERVALS,
  gridDemoSearch,
  readGridDemoSettings,
  writeGridDemoSettings,
} from './demo-url-settings';

ModuleRegistry.registerModules([AllCommunityModule]);

@Component({
  selector: 'grid-auto-refresh-demo',
  imports: [
    AnimatedNoticeText,
    MenuItemHint,
    MenuHintRoot,
    NgTemplateOutlet,
    KbqMarkdown,
    KbqLuxonDateModule,
    AgGridAngular,
    GridTabExit,
    KbqAgGridThemeModule,
    KbqActionsPanelModule,
    KbqButtonModule,
    KbqContentPanelModule,
    KbqDlModule,
    KbqDropdownModule,
    KbqFilterBarModule,
    KbqIconModule,
    KbqLink,
    KbqOverflowItemsModule,
    KbqToolTipModule,
    KbqTopBarModule,
  ],
  providers: [KbqActionsPanel, DateFormatter, MenuHintGroup],
  templateUrl: './grid-auto-refresh.demo.html',
  styleUrl: './grid-auto-refresh.demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GridAutoRefreshDemo {
  readonly articleText = `# Автообновление в таблице

Паттерн подходит для таблиц с любыми данными. Он помогает следить за новыми записями и сохраняет строки на месте, пока человек работает со списком.

## Проверка, вставка и обновление

В паттерне три отдельных действия:

- **Фоновая проверка** обнаруживает новые записи, подходящие под текущие фильтры. Сама проверка не меняет строки на экране.
- **Автоматическая вставка** добавляет обнаруженные записи в таблицу без команды человека, если это не мешает работе со списком.
- **Обновление по команде** загружает актуальный список после нажатия на **Обновить** или панель новых записей.

Период фоновых проверок можно настроить. Если автообновление выключено, проверки и автоматическая вставка прекращаются. Обновление по команде остается доступным.

## Когда записи вставляются автоматически

У таблицы два режима: вставлять новые записи сразу или накапливать их до команды человека. Во втором режиме строки остаются на месте, а о поступлениях сообщает панель под заголовками колонок.

В согласованном варианте автоматическая вставка разрешена, если одновременно выполнены три условия:

- Выбрана сортировка по времени создания от новых записей к старым.
- Нет отмеченных строк и открытой карточки.
- Человек еще не взаимодействовал со списком после последнего обновления.

Прокрутка, выбор строк, открытие карточки или переход к поиску и фильтрам переключают таблицу в режим накопления. Фоновые проверки при этом продолжаются. Другая сортировка тоже переводит таблицу в этот режим.

Возврат к началу списка, снятие всех флажков или закрытие карточки сами по себе не возвращают автоматическую вставку. Так таблица не начинает двигать строки сразу после завершения действия.

После успешного обновления по команде или применения нового поискового запроса, фильтров или сортировки предыдущее взаимодействие больше не учитывается. Условия проверяются заново: если все три выполнены, автоматическая вставка возобновляется. Если осталась открытая карточка, отмеченные строки или другая сортировка, записи продолжают накапливаться.

## Как сортировка влияет на новые записи

Сортировка определяет место записи в списке. Разрешение автоматической вставки определяет, когда эта запись попадет на экран. Это разные правила.

При сортировке по времени создания от новых к старым новые записи появляются сверху, при обратном порядке — снизу. При сортировке по названию, статусу или приоритету они могут оказаться в разных частях таблицы, между существующими строками.

Выбор другой сортировки не мешает обнаруживать новые записи: они накапливаются в панели. После обновления по команде записи занимают места по выбранной сортировке.

## Состояния строк и подсветка

У строки могут одновременно быть несколько состояний:

- **Активная** — ее карточка открыта справа. Активной бывает одна строка. Нажатие на другую строку меняет содержимое карточки.
- **Отмеченная** — ее флажок включен для массовых действий. Таких строк может быть несколько. Панель действий открывается поверх нижней части таблицы.
- **Новая** — запись обнаружена после предыдущего обновления списка. До добавления она учитывается в панели новых записей, а после добавления получает временную подсветку. Это обозначение поступления, а не статус записи в данных.

Основное оформление новых строк — сплошная голубая заливка длительностью 2 секунды после обновления списка. Подсветка плавно появляется и гаснет. Она дополняет фон активной или отмеченной строки. Когда подсветка исчезает, фон основного состояния сохраняется.

Подсвечиваются все новые строки, которые человек видит в течение этих 2 секунд. Фиксированного ограничения по числу строк нет: их количество зависит от размера страницы, видимой области и способа подгрузки данных. Если новая строка появляется при подгрузке, пока подсветка еще идет, она получает подсветку на оставшееся время. После завершения этих 2 секунд прокрутка и подгрузка не запускают подсветку заново.

Если подсвечены соседние строки, их внутренние стыки остаются прямыми. Скругляются только внешние углы группы; у отдельной строки скруглены все углы.

## Панель новых записей и счетчики

В интерфейсе два счетчика:

- Рядом с заголовком — размер списка после последнего обновления, включая записи, до которых еще не прокрутили.
- В панели — число обнаруженных записей, которые подходят под текущие фильтры и еще не добавлены в список. Если точное число недоступно, панель сообщает «Есть новые записи».

Панель остается видимой при прокрутке. Нажатие на ее часть с числом или сообщением запускает обновление по команде. Повторная проверка не считает одну запись дважды. При изменении числа счетчик обновляется с анимацией, а ширина панели плавно подстраивается под текст.

Крестик скрывает уведомление об уже обнаруженных записях. Они продолжают учитываться в счетчике, пока подходят под фильтры и не добавлены в список.

Уведомление появляется снова, когда обнаружена хотя бы одна новая подходящая запись. Важно появление новой записи, а не рост счетчика: прежние записи могут выйти из выбранного периода, поэтому общее число может уменьшиться.

## Что сохраняется после обновления

Обновление по команде сохраняет фильтры и сортировку. Поиск и фильтры загружают список под новые условия. В обоих случаях таблица плавно возвращается к началу.

Активная строка сохраняется, если ее запись осталась в новой выборке. Карточка получает свежие данные. Если запись вышла из выборки, активное состояние сбрасывается и карточка закрывается.

Отмеченные строки сохраняются, только если все они остались в новой выборке. Панель массовых действий остается открытой. Если пропала хотя бы одна отмеченная запись, снимается все выделение и панель закрывается.

Если сохраненная активная или отмеченная строка оказалась дальше загруженного участка, список догружается до нее. Возврат к началу не отменяет сохраненный выбор.

Во время загрузки кнопка **Обновить** показывает ход обновления и сохраняет подпись. Панель новых записей остается доступной: ее можно нажать, даже если проверка уже идет.

## Фокус при закрытии уведомления

Появление панели новых записей не перехватывает фокус. В Tab-последовательности панель находится после Filter Bar и перед гридом: сначала кнопка с числом новых записей, затем крестик закрытия. Скрытая панель не участвует в обходе клавишей Tab.

Если крестик нажат мышью, фокус остается на элементе, с которым человек работал: в поиске, контент-панели или ячейке грида. В поиске сохраняются положение курсора и выделение текста.

Если человек перешел к крестику с клавиатуры и активировал его, после закрытия фокус переходит на точку входа в грид — первый заголовок колонки. Следующий Tab выходит из грида, стрелки позволяют перейти к ячейкам.

Если при закрытии мышью прежний фокус уже потерян или находится внутри исчезающего уведомления, используется тот же запасной вариант — точка входа в грид.

## Ошибка связи

При ошибке таблица сохраняет строки, выбор, карточку и число новых записей. В правом верхнем углу таблицы появляется тост с кнопкой **Повторить**.

При включенном автообновлении в серой подписи идет обратный отсчет до следующей попытки. После каждой ошибки пауза увеличивается, но не превышает двух минут. Число попыток не ограничено: после достижения этой паузы таблица повторяет запрос каждые две минуты, пока связь не восстановится или человек не выключит автообновление.

Тост остается между попытками. При новой ошибке отсчет до следующего запроса обновляется, а таймер закрытия тоста запускается заново. Наведение и фокус приостанавливают только закрытие по таймеру. Запросы продолжаются, даже если не уводить курсор с тоста. После успешного запроса тост закрывается, в том числе под курсором, а проверки возвращаются к выбранному интервалу.

Кнопка **Повторить** закрывает тост и сразу запускает обновление. Крестик только закрывает тост. При следующей ошибке сообщение появится снова.

Если автообновление выключено, ошибка может возникнуть при обновлении по команде: например, человек нажал **Обновить**, а соединения нет. Тогда тост содержит подпись «Автообновление выключено», и следующий запрос запускается только по команде человека, в том числе кнопкой **Повторить**. Без наведения и фокуса тост закрывается через 5 секунд.

Если выключить автообновление при уже открытом тосте ошибки, обратный отсчет заменится подписью «Автообновление выключено», а автоматические попытки прекратятся.

## Возврат на вкладку

Пока вкладка скрыта, фоновые проверки приостановлены. При возвращении данные проверяются сразу, если автообновление включено. Затем интервал отсчитывается заново. Режим работы со списком сохраняется: если до ухода записи накапливались, они продолжат попадать в панель.

## Управление примером

В примере используются вымышленные инциденты. Они поступают сами: иногда по несколько сразу, иногда с паузами. Обновление, фильтры, выбор строк и карточка показывают рабочее поведение таблицы.

Таблица сначала загружает 50 строк; следующие появляются по мере прокрутки вниз. При прокрутке вправо флажки и ID остаются видимыми.

Для этого примера выбран период проверки **5 секунд**, чтобы быстрее увидеть новые записи. Кнопка **Каждые 5 с** в верхней панели позволяет выбрать другой период или выключить автообновление. Настройка периода показана в [демо меню параметров таблицы](/demo/drilldown-menu).

### Варианты оформления и поведения — только для демо

В примере можно сравнить альтернативные оформления уведомления, способы подсветки строк и поведение без точного числа новых записей. Эти переключатели нужны для экспериментов в демо. Основным вариантом подсветки остается сплошная голубая заливка на 2 секунды.

- **Точное число** переключает панель новых записей между счетчиком и сообщением «Есть новые записи». Вариант **Без точного числа** имитирует ситуацию, когда число новых инцидентов недоступно.
- **Белое уведомление**, **Серое уведомление**, **Синее уведомление**, **Светло-синее уведомление** или **Светло-синее уведомление с тенью** — кнопка показывает выбранное оформление панели новых записей и позволяет его сменить. У последнего варианта светло-синий фон и такая же тень, как у белого уведомления.
- **Подсветка: 2 с** позволяет выбрать длительность подсветки новых строк: 0,5, 1, 2 или 3 секунды. Другие длительности нужны для сравнения с основным вариантом. Выбранная длительность применяется при следующем обновлении списка.
- **Стиль: Сплошная заливка** переключает временное обозначение новых строк. Доступны восемь вариантов: сплошная заливка, заливка с синим подчеркиванием толщиной 1 пиксель, градиент слева направо, полоса слева, рамка строки, подчеркивание, диагональная штриховка и мягкое свечение в центре строки. Градиент растет от левого края до 400 пикселей, затем сжимается обратно. Его голубой цвет плавно переходит в прозрачный. Ширина свечения не зависит от ширины таблицы. Альтернативы сплошной заливке представлены только как варианты для сравнения.

### Проверка сценариев — только для демо

- **Ошибка связи** имитирует разрыв соединения. При следующей проверке появится тост с ошибкой. Кнопка меняется на **Восстановить связь**, чтобы завершить этот сценарий.
- **Сценарий** подготавливает таблицу для наблюдения за поступлениями, работы с выбранными строками или просмотра карточки.
- **Сброс примера** в шапке страницы перезапускает поток инцидентов и сохраняет настройки из адреса страницы.
- Действия в карточке и панели массовых действий показывают уведомления. Они не меняют инциденты в примере.

Настройки сохраняются в адресе страницы: период обновления, режим счетчика, оформление уведомления, стиль и длительность подсветки, тема, фильтры, сортировка, сценарий и режим ошибки связи. Скопируйте адрес и отправьте коллеге — у него откроется пример с той же конфигурацией. Инциденты в новом примере будут сгенерированы заново.

Если места в верхней панели не хватает, часть команд находится в меню **Еще**.

## Идеи для проработки

Можно рассмотреть сохранение карточки, если запись вышла из текущей выборки, но по-прежнему доступна для просмотра. В таком варианте карточка остается открытой без активной строки в таблице. Нужно отдельно определить, как сообщать об этом и какие действия оставлять доступными. Этот вариант в примере не реализован: сейчас при выходе записи из выборки карточка закрывается.
`;

  private readonly themeService = inject(KbqThemeService);
  private readonly demoPath = window.location.pathname;
  private readonly initialSettings = readGridDemoSettings(
    window.location.search,
    this.themeService.mode(),
  );
  readonly server = new IncidentServer();
  readonly state = new AutoRefreshController(this.server, this.initialSettings);
  readonly connectionOffline = signal(this.initialSettings.offline);
  private readonly selectedScenario = signal(this.initialSettings.scenario);
  protected readonly retryCaption = computed(() => {
    const busy = this.state.busy();
    const seconds = this.state.secondsUntilCheck();
    return busy
      ? 'Повторное обновление'
      : seconds !== null
        ? `Следующая попытка через ${seconds} с`
        : 'Автообновление выключено';
  });
  readonly context: IncidentGridContext = { controller: this.state };
  readonly savedFilters: KbqFilter[] = [
    { ...filterFromQuery(DEFAULT_QUERY), name: 'Все инциденты', readonly: true, saved: true },
    {
      ...filterFromQuery({ ...DEFAULT_QUERY, status: 'new', severity: 4 }),
      name: 'Новые критические',
      readonly: true,
      saved: true,
    },
  ];
  readonly incidentFilters = new IncidentFilters(this.state);
  readonly filter = this.incidentFilters.filter;
  readonly templates = FILTER_TEMPLATES;
  readonly statusLabels = STATUS_LABELS;
  readonly severityLabels = SEVERITY_LABELS;
  readonly ready = signal(false);
  readonly noticeText = signal('');
  readonly instantNoticeExit = signal(false);
  private noticeActivation = 0;
  private readonly noticePanel = viewChild('newRecordsPanel', {
    read: ElementRef<HTMLElement>,
  });
  readonly workspaceWidth = signal(window.innerWidth);
  readonly minPanelWidth = 400;
  readonly compactCard = computed(() => this.workspaceWidth() < this.minPanelWidth + 336);
  readonly panelWidth = computed(() =>
    this.compactCard()
      ? Math.max(this.minPanelWidth, this.workspaceWidth() - 16)
      : Math.min(480, this.workspaceWidth() - 336),
  );
  readonly panelMaxWidth = computed(() =>
    this.compactCard() ? this.panelWidth() : Math.min(680, this.workspaceWidth() - 336),
  );
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly intervals = REFRESH_INTERVALS;
  readonly noticeStyle = signal<GridDemoSettings['noticeStyle']>(this.initialSettings.noticeStyle);
  readonly noticeStyles = NOTICE_STYLES;
  readonly noticeStyleLabel = computed(() =>
    this.noticeStyle() === 'theme-fade-shadow'
      ? 'Светло-синее уведомление с тенью'
      : `${this.noticeStyles.find(({ id }) => id === this.noticeStyle())!.label} уведомление`,
  );
  readonly highlightDurations = HIGHLIGHT_DURATIONS;
  readonly highlightDurationLabel = computed(
    () => this.highlightDurations.find(({ ms }) => ms === this.state.highlightDurationMs())!.label,
  );
  readonly highlightStyle = signal<GridDemoSettings['highlightStyle']>(
    this.initialSettings.highlightStyle,
  );
  readonly highlightStyles = HIGHLIGHT_STYLES;
  readonly highlightStyleLabel = computed(
    () => this.highlightStyles.find(({ id }) => id === this.highlightStyle())!.label,
  );
  readonly controls = [
    'refresh',
    'interval',
    'count',
    'appearance',
    'highlight',
    'highlightStyle',
    'connection',
    'scenario',
  ];
  readonly controlHints = {
    refresh: 'Показать актуальные инциденты и вернуться к началу таблицы',
    interval: 'Период автообновления',
    count: 'Проверить панель новых записей с точным числом и без него',
    appearance: 'Сравнить варианты оформления панели новых записей',
    highlight: 'Длительность подсветки новых строк',
    highlightStyle: 'Стиль подсветки новых строк',
    disconnect: 'Имитировать ошибку связи при следующем обновлении',
    restore: 'Завершить имитацию ошибки связи',
    scenario: 'Подготовить таблицу для проверки одного из сценариев',
    exactCount: 'Показать число новых инцидентов, подходящих под текущие фильтры',
    unknownCount: 'Имитировать отсутствие точного числа новых инцидентов',
    observe: 'Закрыть карточку, снять выбор и показать актуальный список',
    select: 'Выбрать две первые строки и открыть панель массовых действий',
    card: 'Открыть карточку первого инцидента',
    action: 'Демонстрационное действие: показать уведомление без изменения инцидентов',
  };
  readonly cardActions = [
    { id: 'assign', label: 'Назначить', feedback: 'Назначение оператора' },
    { id: 'status', label: 'Изменить статус', feedback: 'Изменение статуса' },
  ];
  readonly actions = [
    'Назначить',
    'Изменить статус',
    'Критичность',
    'Запустить сценарий',
    'Объединить',
    'Связать',
  ];
  readonly selectionColumn: SelectionColumnDef = {
    pinned: 'left',
    lockPinned: true,
    lockPosition: 'left',
    suppressMovable: true,
  };
  readonly selection: RowSelectionOptions<Incident> = {
    mode: 'multiRow',
    enableClickSelection: false,
  };
  readonly localeText = {
    ariaRowSelect: 'Нажмите пробел, чтобы выбрать строку',
    ariaRowDeselect: 'Нажмите пробел, чтобы снять выбор',
    ariaHeaderSelection: 'Выбрать все загруженные строки',
    loadingOoo: 'Загрузка…',
    noRowsToShow: 'Инциденты не найдены',
  };
  readonly rowClasses = computed<RowClassRules<Incident>>(() => {
    const activeId = this.state.card()?.id;
    const rows = this.state.snapshot();
    const newIds = new Set(this.state.newlyAppliedIds());
    const joinedAbove = new Set<string>();
    const joinedBelow = new Set<string>();
    for (let index = 1; index < rows.length; index++) {
      if (newIds.has(rows[index - 1].id) && newIds.has(rows[index].id)) {
        joinedAbove.add(rows[index].id);
        joinedBelow.add(rows[index - 1].id);
      }
    }
    const isNew = (data: Incident | undefined): data is Incident =>
      !!data &&
      Date.now() - (this.state.lastApplied() ?? 0) < this.state.appliedHighlightDurationMs() &&
      newIds.has(data.id);
    return {
      'incident-active-row': ({ data }) => !!data && data.id === activeId,
      'incident-new-row': ({ data }) => isNew(data),
      'incident-new-row-joined-above': ({ data }) => isNew(data) && joinedAbove.has(data.id),
      'incident-new-row-joined-below': ({ data }) => isNew(data) && joinedBelow.has(data.id),
    };
  });
  readonly arrivalStyle = () => ({
    '--incident-arrival-duration': `${this.state.appliedHighlightDurationMs()}ms`,
    '--incident-arrival-progress': `${-Math.max(0, Date.now() - (this.state.lastApplied() ?? 0))}ms`,
  });
  private readonly appliedOrder = computed(
    () => new Map(this.state.snapshot().map((row, index) => [row.id, index])),
  );
  // Native headers request sorting; rows keep the applied server order until the query succeeds.
  readonly keepAppliedOrder = ({ nodes }: PostSortRowsParams<Incident>): void => {
    const order = this.appliedOrder();
    nodes.sort((a, b) => (order.get(a.id!) ?? 0) - (order.get(b.id!) ?? 0));
  };
  readonly getRowId = ({ data }: { data: Incident }) => data.id;
  readonly defaults: ColDef<Incident> = {
    sortable: true,
    sortingOrder: ['desc', 'asc'],
    resizable: true,
    minWidth: 110,
    suppressKeyboardEvent: ({ event, colDef, data }) => {
      if (
        event.key === 'Enter' &&
        colDef.field !== undefined &&
        data &&
        !(event.target instanceof Element && event.target.closest('a, button, input'))
      ) {
        event.preventDefault();
        this.state.openCard(data);
        return true;
      }
      return false;
    },
  };
  readonly columns: ColDef<Incident>[] = [
    {
      field: 'id',
      headerName: 'ID',
      width: 168,
      minWidth: 168,
      cellRenderer: IncidentIdCell,
      pinned: 'left',
      lockPinned: true,
      lockPosition: 'left',
      suppressMovable: true,
    },
    { field: 'name', headerName: 'Название', width: 240 },
    {
      field: 'severity',
      headerName: 'Критичность',
      width: 144,
      cellRenderer: IncidentSeverityCell,
      valueFormatter: ({ data }) => (data ? SEVERITY_LABELS[data.severity] : ''),
      cellClassRules: {
        'severity-critical': ({ data }) => data?.severity === 4,
        'severity-high': ({ data }) => data?.severity === 3,
      },
    },
    {
      field: 'status',
      headerName: 'Статус',
      width: 100,
      minWidth: 100,
      valueFormatter: ({ data }) => (data ? STATUS_LABELS[data.status] : ''),
    },
    { field: 'assignee', headerName: 'Оператор', width: 180 },
    { field: 'source', headerName: 'Источник', width: 185 },
    {
      field: 'updatedAt',
      headerName: 'Изменен',
      width: 200,
      valueFormatter: ({ value }) => this.formatDate(value),
    },
    {
      field: 'createdAt',
      headerName: 'Зарегистрирован',
      width: 200,
      sort: 'desc',
      valueFormatter: ({ value }) => this.formatDate(value),
    },
  ];
  private readonly grid = signal<GridApi<Incident> | null>(null);
  private readonly injector = inject(Injector);
  private readonly panelService = inject(KbqActionsPanel);
  private readonly gridArea = viewChild<ElementRef<HTMLElement>>('gridArea');
  private readonly dateFormatter = inject<DateFormatter<unknown>>(DateFormatter);
  private returningToTop = false;
  private readonly panelTemplate = viewChild<TemplateRef<unknown>>('actionsPanel');
  private panelRef: KbqActionsPanelRef | null = null;
  private syncing = false;
  private appliedRevision = -1;
  private readonly environmentInjector = inject(EnvironmentInjector);
  private readonly previewCard = viewChild<ElementRef<HTMLElement>>('previewCard');
  private readonly toasts = signal<KbqToastService | null>(null);
  private toastScope?: EnvironmentInjector;
  private errorToast: ReturnType<KbqToastService['show']> | null = null;
  private readonly retryToastActions =
    viewChild.required<TemplateRef<unknown>>('retryToastActions');
  private readonly retryToastCaption =
    viewChild.required<TemplateRef<unknown>>('retryToastCaption');
  private previousToastAttempt = 0;
  private previousToastRetryDelay = 0;
  private errorToastRemainingMs = 0;
  private readonly urlSettings = computed<GridDemoSettings>(() => ({
    intervalMs: this.state.intervalMs(),
    exactCount: this.state.exactCount(),
    noticeStyle: this.noticeStyle(),
    highlightStyle: this.highlightStyle(),
    highlightDurationMs: this.state.highlightDurationMs(),
    offline: this.connectionOffline(),
    theme: this.themeService.mode(),
    scenario: this.selectedScenario(),
    query: this.state.query(),
  }));

  constructor() {
    const destroy = inject(DestroyRef);
    this.server.offline = this.connectionOffline();
    this.themeService.setMode(this.initialSettings.theme);
    if (this.initialSettings.scenario !== 'observe') this.scenario(this.initialSettings.scenario);
    effect(() => {
      if (window.location.pathname === this.demoPath)
        writeGridDemoSettings(this.urlSettings(), window);
    });
    const restoreUrl = () => {
      if (window.location.pathname !== this.demoPath) return;
      const settings = readGridDemoSettings(window.location.search, this.themeService.mode());
      if (gridDemoSearch(settings) === gridDemoSearch(this.urlSettings())) return;
      this.state.setInterval(settings.intervalMs);
      this.state.exactCount.set(settings.exactCount);
      this.state.highlightDurationMs.set(settings.highlightDurationMs);
      this.noticeStyle.set(settings.noticeStyle);
      this.highlightStyle.set(settings.highlightStyle);
      this.connectionOffline.set(settings.offline);
      this.server.offline = settings.offline;
      this.themeService.setMode(settings.theme);
      this.state.setSelection([]);
      this.state.closeCard();
      this.incidentFilters.restore(settings.query);
      this.selectedScenario.set(settings.scenario);
      if (settings.scenario !== 'observe') this.scenario(settings.scenario);
    };
    window.addEventListener('popstate', restoreUrl);
    destroy.onDestroy(() => window.removeEventListener('popstate', restoreUrl));
    effect(() => {
      if (this.state.pendingNoticeVisible()) this.instantNoticeExit.set(false);
    });
    effect(() => {
      // Keep the last label during exit, after the pending count has already reset.
      if (this.state.pendingNoticeVisible()) this.noticeText.set(this.state.pendingText());
    });
    afterNextRender(() => {
      const resize = new ResizeObserver(([entry]) =>
        this.workspaceWidth.set(entry.contentRect.width),
      );
      resize.observe(this.host.nativeElement);
      destroy.onDestroy(() => resize.disconnect());
      const preview = this.previewCard()!;
      this.toastScope = createDemoToastScope(preview.nativeElement, this.environmentInjector);
      const toasts = this.toastScope.get(KbqToastService);
      this.toasts.set(toasts);
      const toastTimer = toasts.timer.subscribe(() => {
        if (!this.errorToast || !toasts.toasts.includes(this.errorToast.ref)) return;
        if (this.state.busy() || document.hidden) return;
        this.errorToastRemainingMs -= 500;
        if (this.errorToastRemainingMs <= 0) toasts.hide(this.errorToast.id);
      });
      destroy.onDestroy(() => toastTimer.unsubscribe());
      this.ready.set(true);
      this.state.start();
      void this.state.setVisibility(document.hidden);
    });
    const visibility = () => void this.state.setVisibility(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    destroy.onDestroy(() => {
      this.state.destroy();
      document.removeEventListener('visibilitychange', visibility);
      this.toastScope?.destroy();
      this.panelRef?.close();
    });
    effect(() => {
      const toasts = this.toasts();
      const error = this.state.error();
      const busy = this.state.busy();
      const attempt = this.state.failedAttempts();
      const retryDelay = this.state.retryDelayMs();
      const failed = attempt > this.previousToastAttempt;
      if (!toasts) return;
      if (!error) {
        if (this.errorToast) toasts.hide(this.errorToast.id);
        this.errorToast = null;
        this.previousToastAttempt = 0;
        this.previousToastRetryDelay = 0;
        this.errorToastRemainingMs = 0;
        return;
      }
      const active = this.errorToast && toasts.toasts.includes(this.errorToast.ref);
      if (!active && failed && !busy) {
        this.errorToast = toasts.show(
          {
            style: KbqToastStyle.Error,
            title: error,
            caption: this.retryToastCaption(),
            actions: this.retryToastActions(),
            closeButton: true,
          },
          0,
        );
      }
      if (this.errorToast && toasts.toasts.includes(this.errorToast.ref)) {
        if (failed || retryDelay !== this.previousToastRetryDelay)
          this.errorToastRemainingMs = Math.max(5000, retryDelay + 5000);
      }
      this.previousToastAttempt = attempt;
      this.previousToastRetryDelay = retryDelay;
    });
    effect(() => {
      const api = this.grid();
      const rows = this.state.visibleRows();
      const ids = new Set(this.state.selectedIds());
      const revision = this.state.revision();
      if (!api || api.isDestroyed()) return;
      this.syncing = true;
      if (revision !== this.appliedRevision) {
        this.returningToTop =
          (this.gridArea()?.nativeElement.querySelector('.ag-body-viewport')?.scrollTop ?? 0) > 0;
      }
      api.setGridOption('rowData', [...rows]);
      api.forEachNode((node) =>
        node.setSelected(!!node.id && ids.has(node.id), false, 'rowDataChanged'),
      );
      const sort = this.state.query().sort;
      api.applyColumnState({
        state: [{ colId: sort.field, sort: sort.direction }],
        defaultState: { sort: null },
      });
      api.refreshHeader();
      if (revision !== this.appliedRevision) {
        this.appliedRevision = revision;
        const viewport =
          this.gridArea()?.nativeElement.querySelector<HTMLElement>('.ag-body-viewport');
        if (this.returningToTop && viewport) {
          afterNextRender(() => this.scrollToBeginning(viewport), { injector: this.injector });
        } else if (rows.length) api.ensureIndexVisible(0, 'top');
      }
      this.syncing = false;
    });
    effect(() => {
      const selected = this.state.selectedIds().length;
      if (!this.ready()) return;
      if (selected && !this.panelRef) {
        const template = this.panelTemplate();
        const host = this.gridArea();
        if (template && host) {
          const ref = this.panelService.open(template, {
            overlayContainer: host,
            maxWidth: 'calc(100% - 32px)',
          });
          this.panelRef = ref;
          ref.beforeClosed.subscribe(() => {
            if (this.panelRef === ref) {
              this.panelRef = null;
              if (this.state.selectedIds().length) this.state.setSelection([]);
            }
          });
        }
      } else if (!selected && this.panelRef) {
        const ref = this.panelRef;
        this.panelRef = null;
        ref.close();
      }
    });
  }

  async showNewRecords(event: MouseEvent): Promise<void> {
    const activation = ++this.noticeActivation;
    this.instantNoticeExit.set(event.detail === 0);
    const request = this.state.refresh();
    const focusTarget = this.focusOutsideNotice();
    if (!(await request)) {
      if (activation === this.noticeActivation) this.instantNoticeExit.set(false);
      return;
    }
    afterNextRender(
      () => {
        if (activation === this.noticeActivation && !this.state.pendingNoticeVisible()) {
          this.focusOutsideNotice(focusTarget);
        }
      },
      { injector: this.injector },
    );
  }

  dismissNewRecords(event: MouseEvent): void {
    this.noticeActivation++;
    this.instantNoticeExit.set(event.detail === 0);
    const active = document.activeElement;
    if (
      event.detail === 0 ||
      !active ||
      active === document.body ||
      this.noticePanel()?.nativeElement.contains(active)
    ) {
      this.focusGridEntry();
    }
    this.state.dismissPendingNotice();
  }

  private focusGridEntry(): void {
    const api = this.grid();
    if (!api || api.isDestroyed()) return;
    const column = api.getAllDisplayedColumns()[0];
    if (column) api.setFocusedHeader(column);
  }

  private focusOutsideNotice(previousTarget?: Element): HTMLButtonElement | undefined {
    const active = document.activeElement;
    if (
      active &&
      active !== document.body &&
      active !== previousTarget &&
      !this.noticePanel()?.nativeElement.contains(active)
    )
      return;
    const preferred = this.host.nativeElement.querySelectorAll<HTMLButtonElement>(
      '[data-control="refresh"], .topbar button[kbqOverflowItemsResult]',
    );
    const fallback = this.host.nativeElement.querySelectorAll<HTMLButtonElement>('.topbar button');
    const target = [...preferred, ...fallback].find(
      (candidate) =>
        !candidate.disabled &&
        !(this.state.busy() && candidate.getAttribute('data-control') === 'refresh') &&
        !candidate.closest('[aria-hidden="true"]') &&
        candidate.getClientRects().length > 0,
    );
    target?.focus();
    return target;
  }
  sortChanged(event: SortChangedEvent<Incident>): void {
    if (this.syncing) return;
    const next = event.api.getColumnState().find((column) => column.sort);
    if (!next?.sort) return;
    const applied = this.state.query();
    if (next.colId === applied.sort.field && next.sort === applied.sort.direction) return;
    this.syncing = true;
    event.api.applyColumnState({
      state: [{ colId: applied.sort.field, sort: applied.sort.direction }],
      defaultState: { sort: null },
    });
    this.syncing = false;
    void this.incidentFilters.changeSort({
      field: next.colId as IncidentSortField,
      direction: next.sort,
    });
  }
  rowClicked(event: RowClickedEvent<Incident>): void {
    if (event.event instanceof MouseEvent && (event.event.ctrlKey || event.event.metaKey)) return;
    const target = event.event?.target;
    if (target instanceof Element && target.closest('a, button, input, .ag-selection-checkbox'))
      return;
    if (event.data) this.state.openCard(event.data);
  }
  private scrollToBeginning(viewport: HTMLElement): void {
    if (!this.returningToTop) return;
    if (viewport.scrollTop <= 1) {
      this.cancelReturnScroll();
      return;
    }
    // CSS scroll-behavior breaks AG Grid's synchronous ensureIndexVisible loop; animate only this return.
    viewport.scrollTo({
      top: 0,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
  scrollEnded(event: BodyScrollEndEvent): void {
    if (event.direction === 'vertical') this.cancelReturnScroll();
  }
  cancelReturnScroll(): void {
    this.returningToTop = false;
  }
  gridReady(event: GridReadyEvent<Incident>): void {
    this.grid.set(event.api);
    this.syncHighlightGradient(event.api);
  }
  syncHighlightGradient(api: GridApi<Incident>): void {
    const area = this.gridArea()?.nativeElement;
    if (!area || api.isDestroyed()) return;
    const pinnedStart = api
      .getDisplayedLeftColumns()
      .reduce((width, col) => width + col.getActualWidth(), 0);
    const pinnedEnd = api
      .getDisplayedRightColumns()
      .reduce((width, col) => width + col.getActualWidth(), 0);
    const { left, right } = api.getHorizontalPixelRange();
    const width = pinnedStart + right - left + pinnedEnd;
    // All row segments share one gradient, including pinned columns and horizontal scrolling.
    area.style.setProperty('--incident-gradient-width', `${width}px`);
    area.style.setProperty('--incident-gradient-center-offset', `${left - pinnedStart}px`);
    area.style.setProperty('--incident-gradient-end-offset', `${pinnedEnd - width}px`);
  }
  selectionChanged(event: SelectionChangedEvent<Incident>): void {
    if (!this.syncing && event.source !== 'rowDataChanged')
      this.state.setSelection(event.api.getSelectedRows().map((row) => row.id));
  }
  scrolled(event: BodyScrollEvent<Incident>): void {
    if (event.direction === 'horizontal') this.syncHighlightGradient(event.api);
    if (this.syncing) return;
    if (this.returningToTop && event.direction === 'vertical') {
      if (event.top <= 1) this.cancelReturnScroll();
      return;
    }
    if (event.direction === 'horizontal') {
      if (event.left > 0) this.state.protect('Прокрутка списка');
      return;
    }
    if (event.top > 0) this.state.protect('Прокрутка списка');
    if (event.api.getLastDisplayedRowIndex() >= this.state.visibleRows().length - 8)
      this.state.loadMore();
  }
  filterChanged(filter: KbqFilter | null): Promise<void> {
    return this.incidentFilters.change(filter);
  }
  intervalLabel(ms: number): string {
    return ms ? `Каждые ${ms / 1000} с` : 'Выключено';
  }
  scenario(kind: DemoScenario): void {
    this.selectedScenario.set(kind);
    if (kind === 'observe') {
      this.state.setSelection([]);
      this.state.closeCard();
      void this.state.refresh();
    } else if (kind === 'select')
      this.state.setSelection(
        this.state
          .visibleRows()
          .slice(0, 2)
          .map((row) => row.id),
      );
    else if (this.state.visibleRows()[0]) this.state.openCard(this.state.visibleRows()[0]);
  }
  acknowledge(action: string): void {
    this.notify(`${action} · Выбрано: ${this.state.selectedIds().length}`);
  }
  retryUpdate(): void {
    if (this.errorToast) this.toasts()?.hide(this.errorToast.id);
    this.errorToast = null;
    this.errorToastRemainingMs = 0;
    void this.state.refresh();
  }
  toggleConnection(): void {
    this.connectionOffline.update((offline) => !offline);
    this.server.offline = this.connectionOffline();
    if (!this.connectionOffline()) void this.state.poll();
  }
  notify(message: string): void {
    this.toasts()?.show({ title: message, closeButton: true });
  }
  formatDate(value: number | null): string {
    return value === null
      ? 'ещё не выполнялась'
      : this.dateFormatter.absoluteShortDateTime(this.dateFormatter.adapter.parse(value, null), {
          seconds: true,
        });
  }
}
