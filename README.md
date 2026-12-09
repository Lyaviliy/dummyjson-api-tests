# DummyJSON API tests

Автотесты API [DummyJSON](https://dummyjson.com/) — разделы **auth** и **products** — на Playwright Test (TypeScript, без браузера, только `request`).

## Запуск

```bash
npm install
npm test              # все тесты
npm run test:auth     # только авторизация
npm run test:products # только продукты
npm run report        # HTML-отчёт
```

Требуется Node.js 18+. Браузеры Playwright не нужны.

## Что покрыто

**Auth** (`tests/auth.spec.ts`)
- `POST /auth/login`: успех (структура, JWT), неверный пароль, несуществующий пользователь, пустое тело / нет username / нет пароля, `expiresInMins`
- `GET /auth/me`: валидный токен, без токена, строка, не похожая на JWT; токен с испорченной подписью (известный баг, 500)
- `POST /auth/refresh`: успех (новый токен работает), без токена, невалидный токен

**Products** (`tests/products.spec.ts`)
- `GET /products`: структура, `limit`/`skip`, `limit=0`, `select`, сортировка
- `GET /products/:id`: успех, 404, нечисловой id
- `GET /products/search`: есть и нет результатов
- Категории: `category-list`, `categories`, `category/:slug`, неизвестная категория
- `POST add`, `PUT`, `PATCH`, `DELETE` (DummyJSON их симулирует, данные не сохраняет), 404 на несуществующем

## Найденное поведение API

- `GET /auth/me` с JWT с испорченной подписью или структурой (например `invalid.token.value`) возвращает **500** вместо 401. Тест помечен `test.fail()` — он «зелёный», пока баг есть, и покраснеет, когда его исправят.
- Неверные учётные данные дают **400**, а не 401.

Тестовый пользователь из документации: `emilys` / `emilyspass`.
