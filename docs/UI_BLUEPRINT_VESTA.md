# Vesta UI Blueprint (Reference for OCLP AMC Tracker)

Source inspected: `/Users/growthjockey/Projects/vesta` (`neptune`, `pietas`, `sol`, `packages/aergia`, `packages/ananke`, `sancus`).

## Design Token Adoption
- Active CSS token file ported verbatim to [src/styles/vesta-theme.css](file:///Users/growthjockey/Test/AMC_Tracker/src/styles/vesta-theme.css) from `packages/aergia/src/styles/theme.css`.
- Supports **light** and **dark** modes via `<html data-color-mode="light" | "dark">` (Tailwind v4 `@custom-variant dark`).
- Core ADS surfaces/brand/status colors:
  - Light: surface `#ffffff`, sunken `#f8f8f8`, text `#292a2e`, subtle `#505258`, border `#0b120e24`, brand `#1868db`, success `#5b7f24`, warning `#9e4c00`/`#fbc828`, danger `#c9372c`.
  - Dark: surface `#1f1f21`, raised `#242528`, overlay `#2b2c2f`, sunken `#18191a`, text `#bfc1c4`, border `#e3e4f21f`, brand `#669df1`.
- Typography: `Atlassian Sans` / system sans stack, `Atlassian Mono` monospace stack, utility classes `.text-ds-font-heading-*`, `.text-ds-font-body-*`, `.text-ds-font-metric-*`, `.text-ds-font-code`.
- Spacing: `ds-space-0` through `ds-space-1000`. Radii: `050` (`2px`), `100` (`4px`), `200` (`8px`), `300` (`12px`), `400` (`16px`), `circle`.

## Shell Layout Adopted
- Matches Vesta `AdminPageLayout` / `WorkspacePageScaffold`:
  - `48px` sticky top header (`TopNavStart`: sidebar toggle + Site/Warehouse Switcher; `TopNavEnd`: theme toggle + user menu).
  - Collapsible desktop sidebar: `240px` expanded / `54px` collapsed with hover-expand (`shadow-lg`) and `duration-300 ease-in-out`.
  - Mobile slide-out navigation drawer.
  - Persistent UI preferences (`theme`, `isDesktopSidebarCollapsed`) validated by Zod and saved in `localStorage`.

## Stack Adaptation Note
- Vesta uses Vite + TanStack Router + `@atlaskit/*` + `@mantine/*` + `@headlessui/react` + commercial `ag-grid-enterprise`.
- AMC Tracker keeps **Next.js App Router + Tailwind CSS v4** (per `AGENTS.md`) and rebuilds Vesta Aergia/Ananke's exact component APIs with **`@headlessui/react` + `@tanstack/react-table` + `@tanstack/react-query` + `lucide-react`**. No `ag-grid-enterprise` or triple-UI runtime CSS conflicts.
