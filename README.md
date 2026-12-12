# Kalito · АРМ (админ-панель)

Рабочее место сотрудников Kalito: объявления, модерация жалоб, повторы, источники и конвейер, справочник районов, клиенты и риелторы, заявки и радар, поддержка, тексты на трёх языках, сотрудники и роли, аудит, настройки.

Бэкенд: [makon-backend](https://github.com/Uzwebprogram/makon-backend). Клиентское приложение: [makon-mini-app](https://github.com/Uzwebprogram/makon-mini-app).

## Вход и роли

Только через Keycloak (realm `makon-staff`, клиент `makon-admin`, Authorization Code + PKCE, обязательный TOTP). Роли: ADMIN, MODERATOR, ANALYST, MARKETER, SUPPORT, FINANCE. Меню показывает только разрешённые разделы; права проверяет каждый сервис на бэкенде.

Разделы из прототипа, запланированные после MVP (аналитика, отчёты, новостройки, ИИ-разбор, маркетинг, деньги, мониторинг), показаны с пометкой «скоро».

## Запуск

```bash
npm install
cp .env.example .env.local
npm run dev            # http://localhost:5173
npm run build          # tsc + vite build → dist/
```

| Переменная | Значение |
|---|---|
| `VITE_API_URL` | адрес gateway, например `http://localhost:8000` |
| `VITE_KEYCLOAK_URL` | адрес Keycloak, например `http://localhost:8080` |
| `VITE_KEYCLOAK_REALM` | `makon-staff` |
| `VITE_KEYCLOAK_CLIENT_ID` | `makon-admin` |
| `VITE_DEV_STAFF_ROLES` | только для локальной вёрстки без Keycloak (в production-сборке игнорируется) |

Keycloak и API поднимаются из makon-backend: `docker compose up --build`. Первый администратор и временный пароль печатает `infra/dev/gen-env.sh`.

## Docker

```bash
docker build --build-arg VITE_API_URL=https://api.example.uz --build-arg VITE_KEYCLOAK_URL=https://auth.example.uz -t makon-arm .
```

## Структура

```
src/
  App.tsx          оболочка: сайдбар, хлебные крошки, маршруты, 403/404
  auth.ts          keycloak-js: вход, обновление токена, роли
  nav.ts           меню и доступ по ролям
  api.ts           клиент API
  pages/           Dashboard, Listings, Moderation, Data, People, Radar, Service, System
  ui/kit.tsx       общие компоненты
  styles.css       стиль из утверждённого прототипа
```
