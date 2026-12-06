# Sky Dash

Third-person endless runner for the web, in the vein of Jetpack Joyride. This repository is the foundation only: a Vite + TypeScript + Three.js page that fills the window with a lit spinning cube and a small FPS counter. Gameplay is not in this tree yet.

Live site: https://anhndse05746.github.io/Sky-dash/

## Run locally

Node.js 22 (see `.node-version`).

```bash
npm ci
npm run dev
```

Dev server: http://localhost:5173/Sky-dash/

```bash
npm run build
npm run preview
```

Production preview: http://localhost:4173/Sky-dash/

The app is served from `/Sky-dash/` so the production build matches GitHub Pages.

## Scripts

| Script         | What it does                                           |
| -------------- | ------------------------------------------------------ |
| `dev`          | Vite dev server                                        |
| `build`        | Production bundle into `dist/`                         |
| `preview`      | Serve `dist/`                                          |
| `typecheck`    | `tsc --noEmit`                                         |
| `lint`         | ESLint (flat config, typescript-eslint)                |
| `format`       | Prettier write                                         |
| `format:check` | Prettier check                                         |
| `bundle-size`  | Gzip and Brotli sizes for JS, CSS, and HTML in `dist/` |

`bundle-size` fails when total gzipped JS exceeds `jsGzipBudgetBytes` in `bundle-budget.json` (250 KiB).

## CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every pull request and every push to `main`, on a GitHub-hosted runner: `npm ci` (npm cache), typecheck, lint, format check, build, then the bundle-size report. The report is printed in the job log and written to the job summary.

## Deploy

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) typechecks `main`, builds it, checks the JS gzip budget, and publishes `dist/` with `actions/configure-pages`, `actions/upload-pages-artifact`, and `actions/deploy-pages`. No secrets. Pages write access is limited to the deploy job.

Before the first deploy, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The site is then at https://anhndse05746.github.io/Sky-dash/.
