# The Corner Loaf

The Corner Loaf is an artisanal neighbourhood bakery located on Boundary Road in East Legon, Accra. Marcus bakes fresh sourdough bread and pastries in small morning batches.

---

## Run locally

### Prerequisites

- [Node.js](https://nodejs.org/) (version specified in `.nvmrc`)
- npm

### Setup and Development

1. **Clone the repository and install dependencies:**

   ```bash
   git clone https://github.com/jandoh08/the-corner-loaf.git
   cd the-corner-loaf
   npm install
   ```

2. **Start the local development server:**
   ```bash
   npm run dev
   ```
   Open the local URL Vite prints, `http://localhost:5173${VITE_BASE_URL}`, in your browser. `VITE_BASE_URL` defaults to `/the-corner-loaf/` in `vite.config.js`.

### Available Scripts

| Script         | Command                | Description                                                                     |
| :------------- | :--------------------- | :------------------------------------------------------------------------------ |
| `dev`          | `npm run dev`          | Starts the Vite development server with Hot Module Replacement                  |
| `build`        | `npm run build`        | Runs strict TypeScript validation, then builds the production site into `dist/` |
| `preview`      | `npm run preview`      | Locally serves the production build in `dist/`                                  |
| `typecheck`    | `npm run typecheck`    | Type-checks app code without Jest types, then the whole project with tests      |
| `lint:js`      | `npm run lint:js`      | Runs ESLint on every file in the project (`eslint .`, `--max-warnings 0`)       |
| `lint:css`     | `npm run lint:css`     | Runs Stylelint on CSS files                                                     |
| `lint`         | `npm run lint`         | Runs TypeScript, ESLint and Stylelint checks                                    |
| `format`       | `npm run format`       | Formats supported files using Prettier                                          |
| `format:check` | `npm run format:check` | Checks Prettier formatting without modifying files                              |
| `test`         | `npm test`             | Runs the Jest unit and DOM test suite with coverage reporting                   |

## Project structure

The application source is organized into modular TypeScript files under `ts/`.
`ts/script.ts` is the Vite entry point; `ts/types.ts` defines menu and order
types, `ts/data.ts` is the structured menu and opening-hours source of truth,
and `ts/helpers.ts` contains shared schedule and validation logic.
`ts/today.ts` (menu and day pills), `ts/order.ts` (order form),
`ts/basket.ts` (basket store and drawer), `ts/contact.ts` (contact form and
opening hours), `ts/hero.ts` (open/closed status and minute polling),
`ts/nav.ts` (active navigation link) and `ts/info-bar.ts` (info bar height)
render, validate and synchronize the customer-facing features. Tests sit beside
the module they cover as `ts/*.test.ts`.

[`tsconfig.json`](tsconfig.json) enables strict checks for the `ts/` source,
including `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Vite
compiles the TypeScript modules for the browser; no `js/` source folder is used.

---

## Project Documentation

The project documentation is organised by module:

- **Module 1 (EE01) — Initial Redesign & Mobile-First Architecture**  
  👉 **[docs/ee01/ee01.md](docs/ee01/ee01.md)**  
  Covers the original audit of the legacy website, initial mobile-first layout sketches, answering the 3 core questions within 5 seconds of loading, semantic foundation, and initial order flow.

- **Module 2 (EE02) — Peer Accessibility Audit & WCAG 2.2 Refactoring**  
  👉 **[docs/ee02/ee02.md](docs/ee02/ee02.md)**  
  Covers the peer accessibility audit of Samuel Attu's website, response and resolution of findings from the peer audit of The Corner Loaf, the layout evolution from EE01 to EE02, and implemented improvements beyond the audit scope (vestibular safety and motor accessibility).

- **Module 3 (EE03) — Dev Tooling & Version Control**  
  👉 **[docs/ee03/ee03.md](docs/ee03/ee03.md)**  
  Covers the codebase comparison and version selection, modular project architecture, Git branching and pull request workflow, review checklist, and repository configuration conventions.

- **Module 4 (EE04) — Applied JavaScript & Interactivity Enhancement**  
  👉 **[docs/ee04/ee04.md](docs/ee04/ee04.md)**  
  Covers the multi-item basket system and slide-over drawer, bakery day-schedule reconciliation, form validation and live pricing, cutoff synchronization, adversarial edge-case hardening, and CSS/Stylelint hygiene.

- **Module 5 (EE05) — TypeScript Fundamentals & Menu Data Modeling**<br>
  👉 **[docs/ee05/ee05.md](docs/ee05/ee05.md)**<br>
  Covers the strict TypeScript migration, typed menu source of truth, runtime quantity guards, pre-order behavior, menu filters, responsive layout fixes, field validation, basket-confirmed ordering, and screenshots.

- **Module 6 (EE06) — Front-End Testing Basics**<br>
  👉 **[docs/ee06/ee06.md](docs/ee06/ee06.md)** (Joshua's investigation, tests, coverage gaps, and edge-case test)<br>
  👉 **[docs/ee06/samuel-investigation.md](docs/ee06/samuel-investigation.md)** (Samuel's Saturday availability investigation)<br>
  👉 **[docs/ee06/samuel-coverage.md](docs/ee06/samuel-coverage.md)** (Samuel's honest coverage explanation and extra empty-menu edge-case test)<br>
  Covers the Saturday availability investigation, Jest + `ts-jest` test setup, unit and DOM test suites across core modules, honest coverage gaps, the `formatWeeklyMenu` and `refreshTimeState` fixes, and both edge-case tests.
