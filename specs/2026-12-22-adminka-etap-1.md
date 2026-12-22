# Задача: новая админка, этап 1: меню, «Сегодня» и «Брони»

Дата: 22.12.2026 · Статус: согласовано (макет одобрен владельцем)

Репозиторий открыт всем: без личных данных, ключей и цен поставщиков.

## Зачем
Админка сейчас одна длинная страница: срочное тонет среди заказов, занятость двух машин не видна.
Макет (закрытый): экраны «Сегодня» и «Брони», на телефоне вариант А (список дел и нижнее меню).

## Что должно произойти
- Меню: от 1024 px слева столбиком, уже 1024 px полосой снизу. Пункты: Сегодня, Брони, Календарь, Еще. «Еще»: журнал МВД, оценки гостей, настройки (как сейчас), отмененные заказы доступны фильтром в «Бронях». Будущих разделов (Автодомы, Статьи, Финансы, Статистика) в меню пока нет: пустых пунктов не показываем.
- **Сегодня** (открывается первым): дата, список дел с одной кнопкой у каждого, занятость на 14 дней, ближайшие выдачи и возвраты со временем и суммой, которую осталось взять (если есть бронь сайта).
- **Брони**: поиск, фильтры (Нужно действие / Впереди / Сейчас / Прошедшие / Отмененные; машина, если их несколько; источник), от 1024 px таблица и справа карточка выбранного заказа с действиями, на телефоне карточки, нажатие открывает заказ. Кнопка «Скачать для Excel» выгружает то, что отфильтровано.
- **Календарь**: занятость по дням для каждой машины на 6 недель с листанием. Видны заказы и закрытые вручную даты. Подпись: дни, занятые только в Yescapa, здесь не видны, если бронь не перенесена в админку.
- Нажатие на заказ везде открывает прежнюю страницу заказа (`OrderView`). Мастер выдачи, акты, журнал, оценки, форма нового заказа, импорт Yescapa работают как раньше.
- Раздел хранится в адресе (`#today`, `#bookings`, `#calendar`, `#more`): обновление страницы и «Назад» браузера работают. Параметры `?id=`, `?start=1`, `?acta=`, `?booking=`, `?from=gestor` работают как раньше.

## Правила списка дел (чистая функция, `today` передается снаружи)
| Условие (отмененные никогда) | Срочность | Кнопка |
|---|---|---|
| `guest_signed`, конец >= сегодня | now | Подписать (открывает мастер, сама ничего не подписывает) |
| `verified`, конец >= сегодня | now | Продолжить выдачу |
| `pending` или `submitted`, начало <= сегодня <= конец | now | Оформить выдачу |
| `signed`, конец <= сегодня, акт возврата не подписан, прошло <= 14 дней | now | Оформить возврат |
| `pending`, начало через 1..7 дней | soon | Напомнить |
| бронь сайта без договора, конец >= сегодня | now, если начало через <= 7 дней, иначе soon | Создать договор |
| бронь Yescapa из почты (imports) | soon | Проверить |
Порядок: now раньше soon, внутри по дате начала. Более старые незакрытые заказы на «Сегодня» не попадают, но видны в «Бронях» по фильтру «Нужно действие».
«Напомнить» выпускает новую ссылку и шлет клиенту письмо, поэтому сначала окно подтверждения: «Отправить … новую ссылку на договор? Старая перестанет работать.»

## Договоренность между частями: `src/lib/admin-orders.ts`
Без импортов через `@/` и без React, чтобы тест node открывал файл напрямую.
```ts
export type Status = "pending" | "submitted" | "verified" | "guest_signed" | "signed" | "cancelled";
export interface OrderRow { id; vehicleId; status: Status; guestName; email; phone; source; bookingRef; number?; startDate; endDate; pickupTime; returnTime; priceTotal: number | null; language; extras?: string[] }   // поля как у Row в admin.contratos.tsx
export interface OrderBooking { id; vehicleId; bookingRef; status; startDate; endDate; pickupTime: string | null; returnTime: string | null; totalWithIva: number; depositAmount: number; remainingAmount: number; guestName; guestEmail; guestPhone; extraIds: string[] }
export interface Order<R extends OrderRow = OrderRow, B extends OrderBooking = OrderBooking> {
  key: string;            // id договора или "b:<id брони>"
  row: R | null; booking: B | null;
  name: string; start: string; end: string; pickupTime: string; returnTime: string;
  vehicleId: string; source: string;   // "web" | "yescapa" | "other"
  total: number | null; remaining: number | null;   // remaining только из брони сайта
  badge: string; tone: "todo" | "wait" | "ok" | "muted"; hint: string;
  returned: boolean; todo: boolean; cancelled: boolean; search: string;
}
export function contractFor(rows, booking): R | undefined;            // перенос нынешнего правила без изменений
export function buildOrders(input: { rows; bookings; actaStatus: Record<string, "draft" | "signed">; today: string }): Order[];
export type TaskAction = "sign" | "resume" | "pickup" | "return" | "remind" | "contract" | "import";
export interface Task { id: string; urgency: "now" | "soon"; action: TaskAction; orderKey: string | null; importId: string | null; title: string; button: string; start: string; vehicleId: string | null }
export function tasksOf(orders: Order[], imports: { id: string; parsed: { guestName?: string; startDate?: string }; vehicleId?: string | null }[], today: string): Task[];
export interface OrderFilter { q: string; when: "todo" | "future" | "current" | "past" | "cancelled"; vehicleId: string; source: string }   // "" = все
export function filterOrders(orders: Order[], f: OrderFilter, today: string): Order[];  // future и todo: ближайшие первыми; past и cancelled: новые первыми
export interface Handover { date: string; time: string; kind: "Выдача" | "Возврат"; order: Order; remaining: number | null }  // remaining только у выдачи
export function handovers(orders: Order[], today: string, days?: number): Handover[];   // days = 14
export interface Bar { key: string; label: string; tone: Order["tone"] | "closed"; from: number; to: number; clippedStart: boolean; clippedEnd: boolean; orderKey: string | null; lane: number }
export function timeline(input: { orders: Order[]; blocks: { id; vehicleId; startDate; endDate }[]; vehicleId: string; start: string; days: number }): { bars: Bar[]; lanes: number };  // from/to: номера дней 0..days-1, оба включительно; день возврата входит; пересекающиеся полосы на разных lane
export function toCsv(orders: Order[], vehicleName: (id: string) => string): string;
export function addDays(iso: string, n: number): string;
```
Поля дат у закрытых дней взять из `api/_lib/blocks.js` (если там другие имена, в `timeline` принимать их).
`toCsv`: разделитель `;`, BOM в начале, строки через CRLF, кавычки удваиваются, значение, которое начинается с `=`, `+`, `-`, `@`, табуляции или CR, получает `'` впереди (кроме чисел). Телефон с `+` тоже: так безопаснее. Колонки: Номер, Клиент, Телефон, Почта, Выдача, Время, Возврат, Время, Ночей, Автодом, Источник, Сумма, Осталось взять, Состояние, Номер брони.
`buildOrders` сохраняет нынешние подписи и подсказки; поправка: у отмененной брони без договора `todo` = false, метка «Отменена».

## Крайние случаи
- Дел нет: «Срочных дел нет», ниже календарь. Заказов нет, ошибка загрузки, медленная загрузка: понятный текст, не пустой экран.
- Одна машина: без выбора машины и ее названия. Менеджер видит только свою (это решает сервер), без пунктов для владельца, как сейчас.
- Длинное имя, пустой телефон, договор без суммы, бронь без времени. Сдача и новая выдача в один день: две полосы.
- «Сегодня» считать по времени Испании (`Europe/Madrid`), а не UTC.
- Тексты в интерфейсе по-русски, без длинного тире.

## Что не трогать
- `api/`, `shared/pricing.js`, оплату, подпись, `/gestor`, `/sign`, OrderView, HandoverWizard, ActaEditor (внутри).
- Отправку писем и отмену: только через нынешние функции `reissue`, `cancel`, `remove`.

## Файлы
- Часть А: `src/lib/admin-orders.ts`, `src/lib/admin-orders.test.js`, `package.json` (только строка `test`).
- Часть Б: `src/components/admin/AdminNav.tsx`, `TodayScreen.tsx`, `BookingsScreen.tsx`, `CalendarScreen.tsx`, `src/routes/admin.contratos.tsx`.

## Как проверить
| Команда или действие | Ожидаемый результат |
|---|---|
| `npm test` | все проходят, правила дел, полосы и CSV закрыты тестами |
| `npm run build` | без ошибок |
| браузер 375 и 1280 px, подставные ответы `/api/contract` | четыре раздела, нет прокрутки вбок, кнопки не ниже 44 px, ошибок в консоли нет |
| `?id=`, `?acta=checkout`, `?booking=`, `?from=gestor` | открывают то же, что раньше |

## Не входит (отдельные задачи)
Из карточки брони в макете: изменить даты и допы, ссылка на доплату, счет в PDF. Они меняют деньги и требуют сервера: отдельное описание.

## Откат
Вернуть коммиты этапа: данные и сервер не меняются.

## Нужно «да» владельца
- выкладка

## Изменено по ходу (22.12)
- Таблица броней с карточкой справа: от 1280 px. На 1024 px не помещались сумма и состояние, там карточки.
- Период «Все» и кнопка «Искать за все время» в пустом результате.
- «Осталось взять» пусто у отмененных и завершенных.
- Сбой любой загрузки виден, «дел нет» при неполных данных не пишем.
