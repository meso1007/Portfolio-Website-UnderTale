# Shoya Horiuchi — Portfolio

An interactive, UNDERTALE-inspired portfolio for **Shoya Horiuchi**, a full-stack engineer.

**Live:** [shoyahoriuchi.com](https://www.shoyahoriuchi.com)

![Shoya Horiuchi — Full-Stack Engineer](public/og-image.png)

## Features

- **Battle-menu navigation** — Projects / Skills / History / Contact
- **Projects** — ATK/DEF flavored cards with self-hosted screenshots, GitHub and live-demo links
- **Skills & History** — grouped skills, work history, and a downloadable resume PDF
- **Guestbook (Save Point)** — messages stored in Notion through a Vercel Function
- **Three routes** — Neutral, Pacifist (spare the developer), and Genocide (attack five times)
- **Developer Room** — hidden route with a terminal, jukebox, hidden archive, achievements and the `ENDING`
- **Audio** — original chiptune BGM generated in code plus Web Audio sound effects (no audio files); BGM and SFX can be muted independently
- **Controls** — `←↑↓→` / `WASD` move, `Z` / `Enter` / `Space` confirm, `X` / `Esc` back, `M` toggle BGM
- **Accessibility** — respects `prefers-reduced-motion`, visible keyboard focus, dialog roles and labels
- **Responsive** — tuned layouts for mobile, `sm`, `md`, and `lg+`
- **SEO** — title/description, canonical, Open Graph, Twitter Card, JSON-LD, `robots.txt`, `sitemap.xml`

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 6 |
| Styling | Tailwind CSS 3 (PostCSS build) |
| Icons | lucide-react |
| Audio | Web Audio API |
| API | Vercel Function (`api/guestbook.ts`) |
| Storage | Notion API (guestbook database) |
| Hosting | Vercel (frontend + function) |
| DNS | Cloudflare |

There is **no separate backend server**. The guestbook function lives in the same Vercel project.

```text
Browser (React SPA)
  ├─ /              → static frontend on Vercel
  ├─ /api/guestbook → Vercel Function → Notion API
  └─ /projects/*, /resume.pdf, /og-image.png, …
```

## Project structure

```text
api/
  guestbook.ts         Vercel Function: list/create Notion guestbook entries
components/
  ArchiveEnding.tsx    multi-scene "THE LAST SAVE" ending
  BattleButton.tsx     command menu button
  Ending.tsx           Pacifist ending
  SavePoint.tsx        guestbook modal (Save Point)
  SequentialTyping.tsx line-by-line typewriter
  SoulHeart.tsx        pixel heart icon
  Typewriter.tsx       typewriter text
views/
  FightView.tsx        projects
  ActView.tsx          skills
  ItemView.tsx         history + resume link
  MercyView.tsx        contact
  SecretView.tsx       developer room
utils/
  achievements.ts      hidden archive collection
  bgm.ts               generated chiptune tracks
  sound.ts             sound effects
  typing.ts            typewriter coordination
config/api.ts          API endpoint configuration
constants.ts           projects, skills, history, biography text
public/
  projects/            optimised project images
  resume.pdf           resume download
  og-image.png         social preview
  favicon.svg, apple-touch-icon.png
  robots.txt, sitemap.xml
```

## Getting started

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev        # http://localhost:3000
```

In development, Vite proxies `/api` to the production deployment (see `vite.config.ts`), so the
guestbook works locally without running a separate server.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |

### Environment variables

The guestbook function needs these variables in the Vercel project:

| Variable | Purpose |
| --- | --- |
| `NOTION_TOKEN` | Notion integration token |
| `NOTION_DATABASE_ID` | ID of the guestbook database |

See `.env.example`. For local function development with `vercel dev`, create `.env.local` from it.

## Editing content

- Projects, skills, history, traits and intro text live in [`constants.ts`](constants.ts)
- Project images live in `public/projects/`
- Resume: replace `public/resume.pdf`
- Social preview: replace `public/og-image.png` (1200×630)
- Site metadata and JSON-LD live in `index.html`

## Deployment

Pushing to `main` triggers a Vercel production deployment (frontend and `/api/guestbook`).
DNS is managed on Cloudflare; the apex domain redirects to `https://www.shoyahoriuchi.com/`.

If Vercel ever misses a push, deploy manually from this linked project:

```bash
npm run deploy
```

GitHub Actions runs lint, typecheck and build on pushes and pull requests (`.github/workflows/ci.yml`).

## Credits

Built by Shoya Horiuchi. Inspired by [UNDERTALE](https://undertale.com/) by Toby Fox. Not affiliated with or endorsed by the original creators.
