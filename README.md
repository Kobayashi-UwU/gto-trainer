# GTO Poker Trainer

A static poker training app for practicing Game Theory Optimal (GTO) decisions. Deal random spots, choose your action, and get instant feedback with equity, outs, and the Rule of 4/2.

## Local development

No build step required. Serve the project root with any static file server:

```bash
python3 -m http.server 8080
```

Open [http://localhost:8080](http://localhost:8080).

## Deploy to Vercel (via GitLab)

### 1. Push to GitLab

```bash
git init
git add .
git commit -m "feat: initial GTO poker trainer"
git remote add origin git@gitlab.com:<your-group>/<your-repo>.git
git branch -M main
git push -u origin main
```

### 2. Import in Vercel

1. Go to [vercel.com/new](https://vercel.com/new)
2. Import your GitLab repository (connect GitLab if prompted)
3. Use these project settings:

| Setting | Value |
|---------|-------|
| Framework Preset | **Other** |
| Root Directory | `.` |
| Build Command | *(leave empty)* |
| Output Directory | `.` |
| Install Command | *(leave empty)* |

4. Click **Deploy**

Vercel will serve `index.html` at the root. Every push to `main` triggers a new deployment automatically.

### 3. Optional: custom domain

In the Vercel project → **Settings** → **Domains**, add your domain and follow the DNS instructions.

## Project structure

```
├── index.html          # App shell
├── css/style.css       # Responsive table UI
├── js/
│   ├── app.js          # Game loop
│   ├── cards.js        # Deck & card rendering
│   ├── hand-evaluator.js
│   ├── scenarios.js    # Random spot generator
│   ├── gto-engine.js   # GTO recommendations
│   ├── outs.js         # Outs & Rule of 4/2
│   └── ui.js           # DOM updates
└── vercel.json         # Vercel static site config
```

## Notes

- GTO frequencies are educational approximations, not solver-exact ranges.
- Requires a modern browser with ES module support.
# gto-trainer
