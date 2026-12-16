import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { KbqIconModule } from '@koobiq/components/icon';
import { KbqListModule } from '@koobiq/components/list';
import { KbqToggleModule } from '@koobiq/components/toggle';

@Component({
  selector: 'list-selection-demo',
  imports: [FormsModule, KbqIconModule, KbqListModule, KbqToggleModule],
  templateUrl: './list-selection.demo.html',
  styleUrl: './list-selection.demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListSelectionDemo {
  protected readonly slow = signal(false);

  protected readonly columns = [
    'Название',
    'Статус',
    'Приоритет',
    'Исполнитель',
    'Срок',
    'Проект',
    'Дата создания',
    'Метки',
  ];
  protected readonly selectedColumns = signal([
    'Название',
    'Статус',
    'Исполнитель',
    'Срок',
    'Метки',
  ]);

  protected readonly channels = [
    { name: 'В приложении', caption: 'В центре уведомлений', icon: 'kbq-bell_16' },
    { name: 'Электронная почта', caption: 'На рабочий адрес', icon: 'kbq-envelope_16' },
    { name: 'Telegram', caption: 'В личные сообщения', icon: 'kbq-telegram_16' },
    { name: 'SMS', caption: 'На основной номер', icon: 'kbq-message_16' },
    { name: 'Вебхук', caption: 'На адрес сервера', icon: 'kbq-globe_16' },
  ];
  protected readonly selectedChannels = signal(['Электронная почта', 'Telegram', 'SMS']);
}
