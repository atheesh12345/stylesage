# StyleSage
n[![CI](https://github.com/atheesh12345/stylesage/actions/workflows/ci.yml/badge.svg)](https://github.com/atheesh12345/stylesage/actions/workflows/ci.yml)

**An AI wardrobe organiser that photographs, tags and styles your own clothes, then shows the outfit on a 3D mannequin.**

Snap a photo of a garment. The background is removed in your browser, a vision model tags it (category, colours, pattern, fabric, formality, warmth), and you review every tag before saving. Each morning StyleSage suggests outfits from *your* wardrobe for the weather and the occasion, explains its picks, and avoids what you wore recently.

**Live demo: [stylesage1.netlify.app](https://stylesage1.netlify.app)** — click **Explore the demo wardrobe** on the sign-in page: 24 sample items and two weeks of history, no sign-up needed. The API runs on a free server that sleeps when idle, so the first load can take up to a minute while it wakes up.

> _Demo GIF placeholder: upload → cut-out → AI tags → outfit in 3D (`docs/demo.gif`)_

| Outfits with a 3D preview | Why this score? |
|---|---|
| ![Outfit recommendations with a 3D mannequin preview](docs/screenshots/outfits.png) | ![Score breakdown table](docs/screenshots/score-breakdown.png) |
| **Wardrobe** | **Wear calendar and stats** |
| ![Wardrobe grid](docs/screenshots/wardrobe.png) | ![Weekly calendar and wardrobe stats](docs/screenshots/calendar.png) |

<p align="center">
  <img src="docs/screenshots/phone-outfits-dark.png" width="240" alt="Outfits on a phone, dark mode" />
  <img src="docs/screenshots/phone-wardrobe-dark.png" width="240" alt="Wardrobe on a phone, dark mode" />
</p>

## What it does

- **Photo → tagged garment.** EXIF is stripped and the background removed *in the browser* (ONNX model via WebAssembly), so the server never receives the raw photo. A vision LLM returns strict JSON validated with zod (one corrective retry, then a fallback built from locally measured colours). Every tag is editable before saving.
- **Outfit recommendations you can audit.** A pure TypeScript engine scores outfits on colour harmony, dress code, weather, pattern clash and freshness. Every score comes with a breakdown table. Optionally an LLM writes short explanations for the top three and may re-rank them, but only among outfits the rules already chose.
- **Live weather.** Open-Meteo forecast for your location or a saved city. No API key needed; responses are cached for 30 minutes.
- **3D preview.** A procedural mannequin (male or female, height and build presets) wearing garment shells textured from your own photos. It is labelled "stylised" because it is not a fit simulation. A 2D flat-lay view is the fallback when WebGL is unavailable.
- **Wear history.** "Wear today", a 7-day calendar, and stats: most and least worn, forgotten for 30+ days, cost per wear. Recently worn items are penalised so suggestions rotate.
- **Built for free hosting.** The API boots in about 95 MB of RAM, survives Render's sleep with a "waking up" banner and automatic retries, and caps AI calls per IP and per day.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (React + Vite on Netlify)"]
    UI[React UI<br/>TanStack Query]
    BG[Background removal<br/>ONNX / WASM]
    R3F[3D preview<br/>React Three Fiber]
  end
  subgraph API["API (Express on Render, free plan)"]
    Routes[Routes + zod validation]
    Engine[[Recommendation engine<br/>pure TS, shared package]]
    AI[LLM provider interface<br/>Gemini / Groq / OpenRouter]
    WX[Weather service<br/>TTL cache]
  end
  UI -- "/api/* (Netlify proxy, same origin,<br/>httpOnly cookie)" --> Routes
  BG -- signed direct upload --> CDN[(Cloudinary)]
  Routes --> Engine
  Routes --> AI --> Gemini[(Gemini Flash-Lite)]
  Routes --> WX --> OM[(Open-Meteo)]
  Routes --> DB[(MongoDB Atlas M0)]
```

```
shared/    zod schemas, colour maths and the recommendation engine (no I/O; used by both sides)
backend/   Express 5 + Mongoose API, AI provider, storage, weather, demo seeding
frontend/  React 19 + Vite SPA, image pipeline, 3D viewer
```

## Design decisions

| Decision | Chosen | Alternatives considered | Why |
|---|---|---|---|
| 3D garments | Procedural lathe-built mannequin, garment shells textured from the user's photo | CC0 GLB avatars with rigged clothes; real cloth simulation or virtual try-on models | Works for *any* uploaded garment, adds no model downloads, runs on low-end phones. Labelled "stylised" in the UI because it is not a fit simulation. |
| Background removal | In the browser (`@imgly/background-removal`, quantised ISNet) | Server-side rembg; a paid API | No GPU or RAM on a 512 MB free server, no cost, and the raw photo never leaves the device. Trade-off: about a 10 s first run while the model downloads, and the AGPL licence (see below). |
| Recommender | Transparent rules first, LLM second (explains and may re-rank the top 3) | Pure LLM; collaborative filtering | Rules are fast (150 items in about 24 ms), testable and explainable. An LLM alone hallucinates item ids and costs a call every time. There are too few users for collaborative filtering. |
| LLM access | OpenAI-compatible provider interface, Gemini Flash-Lite by default | A single vendor SDK | Free tier with vision. Groq and OpenRouter swap in with an env var. Output is zod-validated with one retry. |
| Hosting | Netlify (SPA) + Render (API) + Atlas M0 + Cloudinary | One VPS; serverless functions | Everything on free tiers. Render sleeps, so the client has wake-up handling. |
| Auth across hosts | Netlify proxies `/api/*` to Render (status 200 rewrite) and the session is an httpOnly `SameSite=Lax` cookie | A JWT in localStorage; cross-site `SameSite=None` cookies | The token can't be read by JavaScript, and it isn't affected by third-party-cookie blocking. No CORS in production. |
| Images | Cloudinary signed direct uploads (SDK-free SHA-1 signing); falls back to MongoDB | Uploading through the API | Keeps image bytes off the small API instance. The fallback lets the app run with zero accounts. |
| Wear history | Its own `WearLog` collection, unique index on `{userId, date}` | An array on each item | One write per day, range queries for the calendar, and aggregation pipelines for stats. |
| Demo | A seeded shared account, read-only server-side, reseeded every 6 hours, with original SVG art | Screenshots only | Recruiters can try the real app in one click without breaking it for the next visitor. |

## How outfits are scored

Each candidate (top + bottom, or a dress, plus optional layer and shoes) gets five component scores from 0 to 1. They are combined with fixed weights into a score out of 100:

| Component | Weight | Rule |
|---|---|---|
| Colour | 24% | Pairwise HSL harmony: neutral bases, tonal (same hue), analogous (≤ 40°), complementary (~180°). Clashing saturated hues and too many colour families lose points. |
| Occasion | 26% | Each garment's formality against a fit table for office, college, party, wedding, gym and casual. A core piece that is plainly wrong caps the score, and mixing very formal with very casual is penalised. |
| Weather | 20% | Outfit warmth (1–5) against a target from the feels-like temperature, with ±0.4 tolerance. Open shoes in rain, floor-length hems in rain, and a heavy top over a very light bottom are marked down. |
| Pattern | 10% | One statement pattern is fine; two busy patterns clash. |
| Freshness | 20% | Items worn within your freshness window (default 7 days) are penalised, most heavily if worn yesterday. |

The search runs in two stages: every top × bottom and dress combination is scored, then layers and shoes are tried on the best 60. A layer is only considered when the weather needs the warmth or the occasion calls for one, so outfits don't all come with the same blazer. A **variety** pass then penalises repeats of a garment already used in a higher-ranked outfit, and the "Why?" table shows that penalty too. If an AI provider is configured, the LLM writes the explanations and may reorder the top three. Unknown ids are rejected, and any failure falls back to rule-based text.

## Measured numbers

All measured on a modest Windows laptop.

| | |
|---|---|
| Tests | 90 (engine 22, API 46 with an in-memory MongoDB, UI 22), run in CI on every push |
| Ranking 150 garments | about 24 ms (594 ms before memoised HSL and the two-stage search) |
| API memory at boot (production bundle) | about 95 MB RSS; bundle 79 KB |
| Recommendations | about 0.7 s with a live weather fetch, about 17 ms when the weather is cached |
| Demo reseed | about 150 ms |
| Frontend JS | 146 KB gzipped for the main bundle; the 3D viewer (252 KB gzipped) is lazy-loaded |
| Upload pipeline | about 10 s for the first photo, including the one-off model download |

## Run it locally

Requires Node 22.18+. No accounts are needed: without keys the app uses an in-memory MongoDB, stores images in Mongo, and tags garments from locally measured colours.

```bash
npm install
cp backend/.env.example backend/.env    # set JWT_SECRET; everything else is optional
npm run dev:api                          # API on http://localhost:4000
npm run dev:web                          # app on http://localhost:5173 (proxies /api)
```

Optional keys in `backend/.env`:

- `AI_API_KEY`: a free Gemini key from [Google AI Studio](https://aistudio.google.com) turns on AI tagging and the AI stylist. Set `AI_PROVIDER=groq` or `openrouter` to switch provider.
- `MONGODB_URI`: a MongoDB Atlas connection string, for data that survives restarts.
- `CLOUDINARY_*`: image hosting for cut-outs.
- `DEMO_MODE=true`: seeds the demo account.

## Test

```bash
npm test          # shared engine, API (Supertest + mongodb-memory-server) and UI (Vitest + Testing Library)
npm run typecheck
npm run build
```

## Deploy

Secrets live only in the hosts' dashboards, never in this repository.

1. **MongoDB Atlas:** create a free M0 cluster, a database user, and allow access from anywhere (Render's free plan has no fixed IPs). Copy the connection string.
2. **Render:** *New → Blueprint* and point it at this repo. `render.yaml` creates `stylesage-api` (free plan) and generates `JWT_SECRET`. Enter `MONGODB_URI`, `AI_API_KEY` and, optionally, the `CLOUDINARY_*` values when prompted.
3. **Netlify:** import the repo; `netlify.toml` sets the build. If your Render URL is not `stylesage-api.onrender.com`, update the `/api/*` redirect in `netlify.toml`.
4. Open the Netlify URL. The first request after the API has slept takes about 30–50 s, and the app shows a "waking up" banner meanwhile.

## API

All endpoints are under `/api`, and bodies are JSON validated with zod. Authentication uses the `ss_session` httpOnly cookie.

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Status of the database, AI, storage and demo mode |
| POST | `/auth/signup` · `/auth/login` · `/auth/logout` | Account and session (rate-limited) |
| POST | `/auth/demo` | Sign in to the shared demo wardrobe (when `DEMO_MODE`) |
| GET | `/auth/session` | Current user or `null` (no 401 noise when signed out) |
| GET / PATCH | `/auth/me` | Profile: avatar, height and build, city, freshness window |
| GET | `/ai/status` | Provider, model and remaining daily quota |
| POST | `/ai/tag` | Tag a garment from a small JPEG data URL (per-IP and daily limits) |
| GET | `/images/upload-target` | Signed Cloudinary upload parameters (or the local fallback) |
| POST / GET | `/images` · `/images/:id` | Fallback image storage in MongoDB (type sniffed from magic bytes, owner-only reads) |
| GET / POST | `/items` | List the wardrobe with wear stats; add an item |
| PATCH / DELETE | `/items/:id` | Edit or remove an item |
| POST | `/recommendations` | Ranked outfits for an occasion, date and optional location |
| GET | `/wear?from=&to=` | Wear log for a date range (≤ 62 days) |
| PUT / DELETE | `/wear/:date` | Log or clear the outfit worn on a day |
| GET | `/stats` | Most and least worn, forgotten items, cost per wear, category mix |

## Privacy and safety

- Photos are normalised and re-encoded on the device, which strips EXIF data including GPS. Only the cut-out garment is uploaded.
- Only a 512 px garment image is sent to the AI. The app never uploads photos of people for analysis.
- Coordinates are rounded to about 1 km before they leave the browser.
- Passwords are hashed with bcrypt. The API uses Helmet headers, rate limits on auth and AI, ownership checks on every item, image and wear entry, and a per-user item cap.

## Credits and licences

- **Licence: AGPL-3.0.** The in-browser background removal uses [`@imgly/background-removal`](https://github.com/imgly/background-removal-js) (AGPL-3.0), so this project is AGPL-3.0 too and its full source is public.
- Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).
- [three.js](https://threejs.org/), [React Three Fiber and drei](https://docs.pmnd.rs/) (MIT); icons by [Lucide](https://lucide.dev/) (ISC).
- Demo wardrobe illustrations are original SVGs generated by `scripts/demo-art.mjs` for this project.
- Known advisory: `@imgly/background-removal` pins an older `zod` with a published advisory. The library uses it only to validate its own static config, with no user input, so it is not exploitable here.
