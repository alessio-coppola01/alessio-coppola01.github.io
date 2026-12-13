# Portfolio v3 — React + Vite + Three.js

Source of the new portfolio. The current live site (root `index.html`) stays online until
GitHub Pages is switched to the Actions workflow in `.github/workflows/deploy.yml`.

## Run locally
```bash
cd app
npm install
npm run dev            # http://localhost:5173
npm run build          # production build in app/dist (base "/")
npm run build:preview  # preview build in app/dist-preview (base "/anteprima/")
```

## Edit content
Everything lives in `src/data/projects.ts`:
- `PROJECTS` – title, category, renders, videos, concept/lore, honest contribution, pipeline `stages`.
- Add process screenshots to a stage with `images: ['vorkthaal-sculpt-front.jpg', ...]`
  (files in `public/media/`). Stages without images show text only — nothing is invented.
- Optional per project: `compare: { before, after }` (clay vs final) and `model: { src }` (interactive GLB).
- `HERO_MODEL.src` – path of the hero character, e.g. `'models/vorkthaal.glb'`. Empty = labelled placeholder.

## Preparing a GLB
Export the retopologised character from Maya/Blender as `.glb` with 2K textures, then compress:
```bash
npx @gltf-transform/cli optimize in.glb public/media/models/vorkthaal.glb \
  --compress draco --texture-compress ktx2 --texture-size 2048
```
Draco and KTX2 decoders are self-hosted in `public/draco` and `public/basis` (no CDN).

## Performance notes
- Three.js / React Three Fiber are split into lazy chunks and load only after first paint.
- The canvas pauses when off-screen or in a background tab; DPR adapts via `PerformanceMonitor`.
- `prefers-reduced-motion`: no smooth scroll, no 3D, static fallback render.
