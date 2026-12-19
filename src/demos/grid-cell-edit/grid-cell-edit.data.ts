export const OPERATORS = [
  'Анна Смирнова',
  'Иван Петров',
  'Мария Волкова',
  'Дмитрий Орлов',
  'Не назначен',
];
export const CREATED_AT_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export type IncidentRow = {
  id: string;
  title: string;
  description: string;
  assignee: string;
  createdAt: string;
  referenceUrl?: string;
};

export type AlertRow = {
  system: string;
  event: string;
  severity: string;
  status: string;
};

export type ObjectSignalRow = {
  id: string;
  system: string;
  objectType: string;
  event: string;
  severity: string;
  status: string;
  address: string;
  owner: string;
  description: string;
  lastSeen: string;
};

export const INCIDENT_ROWS: IncidentRow[] = [
  {
    id: 'INC-2026-1042',
    title: 'Фишинговое письмо',
    description: 'Подмена домена в цепочке писем отдела закупок',
    assignee: 'Анна Смирнова',
    createdAt: '2026-10-06',
    referenceUrl: 'https://attack.mitre.org/techniques/T1566/',
  },
  {
    id: 'INC-2026-1041',
    title: 'Подозрительный вход',
    description: 'Вход в VPN из новой геолокации через учётную запись подрядчика',
    assignee: 'Иван Петров',
    createdAt: '2026-10-05',
  },
  {
    id: 'INC-2026-1038',
    title: 'Подбор пароля',
    description: 'Серия неудачных попыток входа в панель управления',
    assignee: 'Мария Волкова',
    createdAt: '2026-10-04',
  },
  {
    id: 'INC-2026-1036',
    title: 'Вредоносное вложение',
    description: 'Антивирус заблокировал архив из внешнего письма',
    assignee: 'Дмитрий Орлов',
    createdAt: '2026-10-03',
  },
  {
    id: 'INC-2026-1031',
    title: 'Утечка токена доступа',
    description: 'Токен API обнаружен в общедоступном репозитории',
    assignee: 'Не назначен',
    createdAt: '2026-10-02',
  },
];
export const ALERT_ROWS: AlertRow[] = [
  { system: 'VPN-шлюз', event: 'Вход из новой страны', severity: 'Высокая', status: 'На проверке' },
  {
    system: 'Почтовый сервер',
    event: 'Фишинговое письмо',
    severity: 'Критически опасная',
    status: 'Назначен',
  },
  {
    system: 'Рабочая станция SEC-14',
    event: 'Массовый подбор пароля',
    severity: 'Средняя',
    status: 'Открыт',
  },
  {
    system: 'Git-сервер',
    event: 'Публичный токен API',
    severity: 'Критически опасная',
    status: 'Сдержан',
  },
  {
    system: 'Система мониторинга',
    event: 'Подозрительная команда PowerShell',
    severity: 'Высокая',
    status: 'Расследование',
  },
  {
    system: 'Портал VPN',
    event: 'Повторные запросы MFA',
    severity: 'Средняя',
    status: 'Открыт',
  },
];
export const OBJECT_SIGNAL_ROWS: ObjectSignalRow[] = [
  {
    id: 'OBJ-NET-044',
    system: 'VPN-шлюз',
    objectType: 'Сетевой шлюз',
    event: 'Вход из новой страны',
    severity: 'Высокая',
    status: 'На проверке',
    address: 'vpn-gw-01 · 10.24.8.14',
    owner: 'Алексей Новиков',
    description: 'Вход выполнен с адреса, который ранее не встречался в этой учётной записи.',
    lastSeen: '7 октября 2026, 09:42',
  },
  {
    id: 'OBJ-MAIL-012',
    system: 'Почтовый сервер',
    objectType: 'Почтовый сервер',
    event: 'Фишинговое письмо',
    severity: 'Критически опасная',
    status: 'Назначен',
    address: 'mail-02 · 10.24.3.12',
    owner: 'Анна Смирнова',
    description:
      'Сообщение содержит ссылку на поддельную страницу входа и имитирует уведомление службы поддержки.',
    lastSeen: '7 октября 2026, 09:27',
  },
  {
    id: 'OBJ-WS-114',
    system: 'Рабочая станция SEC-14',
    objectType: 'Рабочая станция',
    event: 'Массовый подбор пароля',
    severity: 'Средняя',
    status: 'Открыт',
    address: 'SEC-14 · 10.24.18.114',
    owner: 'Мария Волкова',
    description: 'Зафиксирована серия неудачных попыток аутентификации к локальной учётной записи.',
    lastSeen: '7 октября 2026, 09:12',
  },
  {
    id: 'OBJ-GIT-003',
    system: 'Git-сервер',
    objectType: 'Сервер разработки',
    event: 'Публичный токен API',
    severity: 'Критически опасная',
    status: 'Сдержан',
    address: 'git-01 · 10.24.6.3',
    owner: 'Дмитрий Орлов',
    description:
      'Токен доступа обнаружен в открытом репозитории и отозван автоматическим сценарием реагирования.',
    lastSeen: '7 октября 2026, 08:56',
  },
  {
    id: 'OBJ-MON-005',
    system: 'Система мониторинга',
    objectType: 'Сервер мониторинга',
    event: 'Подозрительная команда PowerShell',
    severity: 'Высокая',
    status: 'Расследование',
    address: 'monitor-01 · 10.24.2.5',
    owner: 'Иван Петров',
    description:
      'Команда запущена в интерактивной сессии и требует проверки контекста пользователя.',
    lastSeen: '7 октября 2026, 08:41',
  },
  {
    id: 'OBJ-VPN-016',
    system: 'Портал VPN',
    objectType: 'Портал удалённого доступа',
    event: 'Повторные запросы MFA',
    severity: 'Средняя',
    status: 'Открыт',
    address: 'vpn-portal · 10.24.8.16',
    owner: 'Не назначен',
    description:
      'Пользователь получил несколько запросов подтверждения входа без активной попытки авторизации.',
    lastSeen: '7 октября 2026, 08:15',
  },
];
