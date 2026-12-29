# vibes

A first-person 3D world in the style of GTA San Andreas, split into separate scenes.

## Run with Docker

```bash
docker compose up -d --build
```

Open http://localhost:8088. To use another port: `VIBES_PORT=9000 docker compose up -d --build`.

## Development

```bash
npm install
npm run dev
```

Open http://localhost:5188, or a specific scene with `?scene=1`.

## Adding a scene

1. Create a module in `src/scenes/` that exports `{ id, title, build() }`; `build()` returns a `World`.
2. Add it to `src/scenes/index.js` and it will appear in the menu.
