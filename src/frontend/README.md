# URL Shortener Frontend

This is the frontend application for the URL Shortener project, built with **React Router v7**, **React 19**, and **Tailwind CSS**.

## Tech Stack

- **Library**: [React 19](https://react.dev/)
- **Router**: [React Router v7](https://reactrouter.com/) (Framework Mode) - Incorporates Remix's data APIs and routing capabilities.
- **UI Component Collection**: [shadcn/ui](https://ui.shadcn.com/)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/)
- **Server State Management**: [TanStack Query (React Query)](https://tanstack.com/query/latest)
- **HTTP Client**: [Axios](https://axios-http.com/)
- **Internationalization**: [i18next](https://www.i18next.com/) & [react-i18next](https://react.i18next.com/)
- **Form Handling**: [React Hook Form](https://react-hook-form.com/) + [Zod](https://zod.dev/)
- **Build Tool**: [Vite](https://vitejs.dev/)

## Frontend standards

Before building a page, open [Links](app/features/links/routes/links.tsx) for forms
and tables or [Analytics](app/features/analytics/routes/analytics.tsx) for filters
and charts. Name the reference in the PR. Start from its layout and controls.

### Page design

- Register a TypeScript feature route in [app/routes.ts](app/routes.ts) under
  [DashboardLayout](app/components/layout/dashboard-layout.tsx). The layout supplies
  navigation, the header and the theme switcher. Login is the only standalone route.
  Use React Router `Link` for app navigation and anchors for external destinations.
- Follow the existing page rhythm. Start with `flex flex-col gap-4 pt-4 md:p-8`,
  an `h2` using `text-2xl font-bold tracking-tight` and a short
  `text-muted-foreground` description. Account for outer layout padding on mobile.
  Wrap filters and actions before they can push the page wider than the viewport.
- Check [shared controls](app/components/ui) first. Use the existing Button variants,
  Input, Label, Select and Textarea. Keep one primary action per task, label icon
  buttons, associate field errors with inputs and keep visible keyboard focus.
  Use React Hook Form and Zod for forms that need validation.
- Use semantic utilities such as `bg-card`, `text-foreground`, `text-success` and
  `text-destructive`. Use `--chart-1` through `--chart-5` for series. Define new
  shared colors for both themes in [globals.css](app/styles/globals.css) and map
  them in [tailwind.config.ts](tailwind.config.ts).
- Keep UI state local. Use TanStack Query and the existing API client for server
  data. Design loading, empty, error and success states. Keep destinations and
  tokens out of logs, screenshots and navigation URLs. Use synthetic fixtures.
- Keep Campaigns public. Ask for sign-in before requesting private data. Distinguish
  denied access, an empty result and a temporary error. Clear cached data when
  accounts change. Only report success after the action finishes.
- Show missing measurements as unavailable. A recorded zero is valid. Analytics
  reports clicks only. A rate needs a measured denominator.

### Mobile-first

- Design the base layout at 320 px. Use the dashboard's existing side padding.
  Add columns and desktop controls only when the available width allows it.
  Check 390 px and 1280 px with the sidebar in its default state.
- Keep primary actions and menus within reach without horizontal scrolling.
  Use 44 px touch targets for primary actions. Give long URLs, notes and tags
  room to wrap or truncate them with a way to inspect the original.
- Let dialogs and popovers scroll vertically on short screens. Check the final
  action with the keyboard open on a phone when possible. Stack charts and
  preserve the saved desktop layout when the window narrows.
- Extend the [browser tests](tests/layout.spec.mjs) for new dashboard flows.
  Check the page and its contents. Hiding overflow on the page can hide a
  missing action or a clipped table column.

### Checks before review

Run `pnpm lint`, `node --test tests/campaigns.test.mjs`, `pnpm typecheck` and
`pnpm build` from this directory. Install the Chromium headless shell once with
`pnpm exec playwright install --only-shell chromium`. Run `pnpm test:layout`
after each build. The suite serves the built app on loopback and uses synthetic
API responses and a test clipboard. CI installs the Linux dependencies too.

| Check | What it covers |
| --- | --- |
| [UI tests](tests/ui-policy.test.mjs) | Public assets can include data, fonts and images. HTML, scripts and stylesheets cannot live in `public/`. App code uses TypeScript. Dashboard pages share the registered layout. |
| [ESLint](eslint.config.mjs) | Feature and layout code uses shared controls, router links for local paths and semantic colors. Literal colors, local stylesheets and direct Radix imports are checked. Explicit `any` and console calls in features fail lint. Hidden inputs, chart variables and the existing grid styles are supported. |
| Playwright | CI blocks on overflow or unreachable actions at 320, 390 and 1280 px. Check Links dialogs, Analytics filters, dates and layout persistence, and Campaigns preview and copy. |
| Visual review | Compare the change with its reference at 375 px and 1280 px in light and dark mode. Check navigation, headings, spacing, action hierarchy, keyboard focus, long content and relevant UI states. Record the results and any gaps in the PR. |

Lint can check literal JSX. Review computed classes and the rendered result in the
browser. Use public-safe screenshots or reproducible steps. Include a failing
and a passing example when changing a UI rule.

## Project Structure

The project follows a standard React Router v7 structure with a feature-based organization in `app/`.

```plaintext
src/frontend/
├── app/
│   ├── core/               # Core application logic
│   │   ├── auth/           # Authentication logic (session, cookies)
│   │   ├── config/         # Environment configuration (client & server)
│   │   ├── errors/         # Error handling utilities
│   │   └── http/           # HTTP client setup (Axios)
│   ├── features/           # Feature-based modules (DDD pattern)
│   │   └── [feature]/      # e.g., auth, short-url
│   │       └── routes/     # Route modules for this feature
│   ├── i18n/               # Internationalization configuration
│   ├── lib/                # Utility functions (cn, etc.)
│   ├── providers/          # Global providers (Theme, I18n, Query)
│   ├── styles/             # Global styles (Tailwind directives)
│   ├── entry.client.tsx    # Client-side entry point (Hydration)
│   ├── entry.server.tsx    # Server-side entry point (SSR & Streaming)
│   ├── root.tsx            # Root layout and application shell
│   └── routes.ts           # Route configuration (Config-based routing)
├── components.json         # shadcn/ui configuration
├── package.json            # Dependencies and scripts
├── tailwind.config.ts      # Tailwind CSS configuration
├── tsconfig.json           # TypeScript configuration
└── vite.config.ts          # Vite configuration
```

## Getting Started

### Prerequisites

- **Node.js >= 24.0.0**: This project requires a very recent Node.js version as specified in `package.json`.
- **pnpm**: Package Manager.

### Installation

```bash
cd src/frontend
pnpm install
```

### Development (SPA)

Start the development server:

```bash
pnpm dev
```

This runs the Vite development server. The application will be available at `http://localhost:3000` (vite.config.ts can be adjusted to change the port).

### Build

Build the application for production (SPA Mode):

```bash
pnpm build
```

This command generates static assets in the `build/client` directory.

- `index.html`: The entry point for the SPA.
- `campaigns/index.html`: The prerendered Campaigns dashboard route for existing links and the release probe.
- `campaigns/presets.json`: A local copy of the separately released preset catalog.
- `assets/`: Compiled JavaScript and CSS files.

### Preview Production Build

To preview the static pages and the SPA fallback locally:

```bash
pnpm exec vite preview --outDir build/client
```

### Browser session

Set `session_upstreams` in the private frontend Terraform inputs. Use the exact HTTPS
API bases including their stage prefix. Deploy the reviewed distribution and session
function before switching clients. Confirm that a dashboard deep link returns HTML
and anonymous `/api/auth/users/me` returns 401 with no caching, then verify account
switching and logout. Restore the old web build before rolling back infrastructure.

CloudFront signs requests to an IAM-only Lambda URL. The client includes the SHA-256
of the actual request body for writes. Only the host cookie carries the access token.
The public login revision distinguishes stale tabs. Existing API authorizers still
decide access. Sign-out clears the browser cookie without revoking upstream tokens.
Keep cookie logging disabled and never log request or response bodies.

The function runs on demand without a database, VPC or provisioned concurrency.
Budget for CloudFront requests and transfer, static rewrite invocations, Lambda
requests and duration, and retained logs. No application data grants are needed.

### Deployment (S3 + CloudFront)

Since the application is configured as a SPA (`ssr: false`), you can deploy it to any static hosting service.

**Steps to deploy to AWS S3 + CloudFront:**

1. **Build the project**:

    ```bash
    pnpm build
    ```

2. **Upload to S3**:
    For a new bucket, [seed the catalog](../../README.md#campaign-links) first. Keep
    previous assets for rollback. Upload hashed assets before either HTML entry point.

    ```bash
    aws s3 sync build/client/assets "s3://${FRONTEND_BUCKET}/assets"
    aws s3 cp build/client/campaigns/index.html "s3://${FRONTEND_BUCKET}/campaigns/index.html" --content-type text/html --cache-control no-cache
    aws s3 cp build/client/index.html "s3://${FRONTEND_BUCKET}/index.html" --content-type text/html --cache-control no-cache
    ```

3. **Create Invalidation**:
    Create a CloudFront invalidation to refresh the cache.

    ```bash
    aws cloudfront create-invalidation --distribution-id YOUR_DISTRIBUTION_ID --paths "/*"
    ```

    Open `/campaigns` and `/campaigns/index.html`, verify the form, and check that
    the live presets load. To roll back, restore both previous HTML files and repeat
    the invalidation. Leave the live preset catalog unchanged.

### Type Checking

Run TypeScript type checking:

```bash
pnpm typecheck
```

## Configuration

### Environment Variables

Environment variables are handled in `app/core/config/`.

- `env.client.ts`: Client-side environment variables (exposed via `import.meta.env`).
- `env.server.ts`: Server-side environment variables.

**API URL Configuration**:
Create a `.env` file in `src/frontend/` to configure the API URL.

**Local Development**:

```env
VITE_API_URL=https://api.example.org
```

**Production / Dev Environment**:
The API URL follows the pattern: `https://api.example.org`

### Tailwind CSS & shadcn/ui

- **Tailwind Config**: `tailwind.config.ts` includes the shadcn/ui theme extension.
- **Global Styles**: `app/styles/globals.css` contains Tailwind directives and CSS variables for the theme.
- **Components**: shadcn/ui components are installed into `app/components/ui` (configured in `components.json`).

To add a new shadcn/ui component:

```bash
pnpm dlx shadcn@latest add [component-name]
```

### Internationalization (i18n)

- Configured in `app/i18n/config.ts`.
- Uses `i18next-http-backend` to load translations.
- Translation files should be placed in `public/locales/{lang}/translation.json`.

### Routing

- **Config-based Routing**: Routes are explicitly defined in `app/routes.ts` using the `RouteConfig` API.
- **Feature-based Organization**: Route components are co-located with their features in `app/features/[feature]/routes/`.
- This project does **not** use file-system routing (like Remix or Next.js default), giving more control over the route structure and encouraging domain-driven design.

## Key Dependencies

- `react-router`: Core routing library.
- `@tanstack/react-query`: Data fetching and caching.
- `axios`: HTTP requests.
- `lucide-react`: Icons.

## Notes for Maintainers

- **SPA Mode**: The project is configured as a Single Page Application (`ssr: false` in `react-router.config.ts`).
- **Entry Points**:
    - `entry.client.tsx`: The main entry point that hydrates the application in the browser.
    - `entry.server.tsx`: **Not used** in SPA mode, but kept for potential future SSR re-enablement.
- **Imports**: Use `react-router-dom` for DOM-specific components (`Link`, `Form`, `useSubmit`, etc.) and `react-router` for core hooks/types if needed.
- **Aliases**: `@/*` is configured to point to `./app/*` for cleaner imports.

## Loading Guideline v1.0

### 1. Inline Loading (button / icon)

- If API < 300ms -> Do not show loading
- If API >= 300ms -> Show button spinner
- Button must be disabled during loading
- Loading must not cause layout shift

### 2. Skeleton Loading

- Used for page-level or list-level loading
- Skeleton structure should mimic actual UI
- Skeleton shimmer animation should not be too bright
- Skeleton duration < 3s (otherwise provide hint text)

### 3. Overlay Loading

- Use only when page interaction is blocked
- Do not overuse (avoid blocking flow)

### 4. Long-task Loading

- 3 seconds -> Show "Still working..."
- 10 seconds -> Show "This is taking longer than expected" + retry button

### 5. Prohibited Anti-patterns

- Avoid full-page large spinners (unless blocking flow)
- Avoid flickering loading indicators (do not show if < 300ms)
- Avoid meaningless "loading..." text

## Time Handling Guideline

### 1. Core Principle

- **Backend**: Always stores and returns time in **UTC+0**.
- **Frontend**: Responsible for converting UTC to the **User's Selected Timezone** (or Local Timezone) for display.

### 2. Libraries

- Use `date-fns` for general date manipulation.
- Use `date-fns-tz` for timezone conversions (`toZonedTime`, `fromZonedTime`).

### 3. API Requests (Querying Data)

When querying data by date range (e.g., Analytics), you must convert the user's selected local date range to UTC.

**Example:**
User selects `2023-12-01` in `Asia/Taipei` (UTC+8).

- Start: `2023-12-01 00:00:00` (Taipei) -> `2023-11-30 16:00:00` (UTC)
- End: `2023-12-01 23:59:59` (Taipei) -> `2023-12-01 15:59:59` (UTC)

**Implementation:**

```typescript
import { format } from "date-fns";
import { fromZonedTime } from "date-fns-tz";

// 1. Format local date to string (ignoring local timezone offset)
const fromStr = format(dateRange.from, "yyyy-MM-dd HH:mm:ss");

// 2. Convert string to UTC Date, treating it as if it were in the target timezone
const utcStart = fromZonedTime(fromStr, timezone).toISOString();
```

### 4. API Responses (Displaying Data)

When displaying time-series data, convert the UTC timestamp from the API to the user's selected timezone.

**Implementation:**

```typescript
import { format } from "date-fns";
import { toZonedTime } from "date-fns-tz";

// Convert UTC timestamp to target timezone Date object
const zonedDate = toZonedTime(utcTimestamp, timezone);

// Format for display
const displayDate = format(zonedDate, "yyyy-MM-dd");
