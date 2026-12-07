# StyleSage

AI wardrobe organiser with a 3D outfit preview. **Work in progress**; the full README (architecture, design decisions, scoring, deploy) lands with the final milestone.

## Run locally

```bash
npm install
cp backend/.env.example backend/.env   # set JWT_SECRET; leave MONGODB_URI empty for an in-memory DB
npm run dev:api    # http://localhost:4000
npm run dev:web    # http://localhost:5173 (proxies /api to the API)
npm test
```
