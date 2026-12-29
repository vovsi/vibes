# vibes

3D-мир от первого лица в стиле GTA San Andreas, разбитый на отдельные сцены.

## Запуск в Docker

```bash
docker compose up -d --build
```

Открыть http://localhost:8088. Другой порт: `VIBES_PORT=9000 docker compose up -d --build`.

## Разработка

```bash
npm install
npm run dev
```

Открыть http://localhost:5188, конкретная сцена: `?scene=1`.

## Новая сцена

1. Создать модуль в `src/scenes/`, который экспортирует `{ id, title, build() }`; `build()` возвращает `World`.
2. Добавить его в `src/scenes/index.js`, и он появится в меню.
