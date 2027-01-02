import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  signal,
  viewChildren,
  type WritableSignal,
} from '@angular/core';
import { KbqMarkdown } from '@koobiq/components/markdown';
import { KbqScrollbarViewport } from '@koobiq/components/scrollbar';
import { KbqToggleModule } from '@koobiq/components/toggle';
import { KbqTopBarModule } from '@koobiq/components/top-bar';

import { demoLink } from '../demos.registry';
import { SEVERITY_LABELS, STATUS_LABELS, type Incident } from './internal/incident-model';
import { DrilldownList } from './drilldown-list';
import {
  createListEntries,
  groupIncidentsByName,
  RESOURCE_ENTRIES,
  type ListEntry,
} from './list-drilldown.data';

@Component({
  selector: 'list-drilldown-demo',
  imports: [
    DatePipe,
    DrilldownList,
    KbqMarkdown,
    KbqScrollbarViewport,
    KbqToggleModule,
    KbqTopBarModule,
    NgTemplateOutlet,
  ],
  templateUrl: './list-drilldown.demo.html',
  styleUrl: './list-drilldown.demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListDrilldownDemo {
  protected readonly articleText = `# Навигация во вложенном списке

Вложенная навигация позволяет просматривать группы записей в одной панели. При открытии раздела его содержимое занимает место текущего списка. В верхней строке вложенного списка кнопка возврата показывает название предыдущего уровня.

## Переход между уровнями

Раздел открывается щелчком или клавишами **Enter**, **Пробел** и **→**. Строка возврата и клавиши **←** и **Esc** возвращают на один уровень выше. Направление перехода видно по сдвигу списков. Если в системе включено уменьшение движения, переход происходит без анимации.

Такая же анимация переходов используется в ${demoLink('демо меню настройки грида', 'drilldown-menu')}.

## Выбор записи и панель деталей

В первом примере при открытии страницы выбрана запись **Сканирование портов внутренней сети**. Ее детали отображаются справа. Щелчок, **Enter** или **Пробел** выбирает другую запись и обновляет панель деталей. Открытие раздела сохраняет последнюю выбранную запись.

Голубая заливка появляется только у выбранной записи на текущем уровне. Если запись выбрана внутри раздела, при возврате на родительский уровень заливка исчезает, а детали этой записи остаются справа. В первом примере выбранный раздел отмечен синей точкой слева от шеврона, в третьем — точкой у правого края строки.

## Фокус и положение списка

Клавиши **↑** и **↓** перемещают фокус без изменения выбора. Рамка фокуса видна только при управлении с клавиатуры.

При входе в раздел фокус переходит на выбранную запись на этом уровне или на первый пункт, если выбранной записи здесь нет. При повторном входе выбранная запись снова выделена голубым. Если она за пределами видимой области, список прокручивается до нее с отступом 48 пикселей от края.

При возврате список восстанавливает прежнюю позицию прокрутки, а фокус возвращается на пункт, который открыл раздел.

## Закрепление возврата и прокрутка

Параметр **Закреплять возврат** действует в первом и третьем примерах. При включенном закреплении строка возврата остается наверху, и через нее виден фон панели. При выключенном закреплении она прокручивается вместе с пунктами.

При прокрутке в первом примере под закрепленной строкой видна тень в 1 пиксель. Она скрывается при наведении указателя или фокусе на кнопке возврата. В третьем примере верхний край прокручиваемого списка плавно уходит в прозрачность.

Между бегунком полосы прокрутки и фоном строки остается зазор 4 пикселя. Если содержимое панели целиком помещается в видимую область или прокрутка дошла до края, колесо прокручивает страницу.

## Варианты списка

- **Список с деталями.** Высота панели одинакова на всех уровнях. Пункты с вложенным списком отмечены шевроном справа.
- **Список с высотой по содержимому.** Высота блока плавно подстраивается под количество строк на текущем уровне. Строка возврата находится в начале вложенного списка.
- **Многострочный список без разделителей.** Каждый корневой пункт открывает группу инцидентов. Названия переносятся на несколько строк, а число записей в группах различается. У пунктов с подменю нет шевронов.
`;

  private readonly lists = viewChildren(DrilldownList);
  protected readonly entries = createListEntries();
  protected readonly groupedEntries = groupIncidentsByName(this.entries);
  protected readonly resourceEntries = RESOURCE_ENTRIES;
  protected readonly activeIncident = signal<Incident>(this.entries[0].incident!);
  protected readonly activeIncidentWithoutDividers = signal<Incident>(this.entries[0].incident!);
  protected readonly sticky = signal(true);
  protected readonly colorful = signal(false);
  protected readonly severityLabels = SEVERITY_LABELS;
  protected readonly statusLabels = STATUS_LABELS;

  protected setSticky(value: boolean): void {
    this.sticky.set(value);
    for (const list of this.lists()) {
      if (!list.fitContent()) list.setSticky(value);
    }
  }

  protected selectIncident(
    entry: ListEntry,
    selection: WritableSignal<Incident>,
    details: HTMLElement,
  ): void {
    if (!entry.incident) return;
    selection.set(entry.incident);
    details.scrollTop = 0;
  }
}
