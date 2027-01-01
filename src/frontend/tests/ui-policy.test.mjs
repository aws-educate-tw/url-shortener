import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { ESLint } from "eslint";
import routes from "../app/routes.ts";

const eslint = new ESLint();
const feature = "app/features/example/routes/example.tsx";

function filesMatching(folder, pattern) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory() && pattern.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
}

test("public contains assets only, never a second frontend", () => {
  const pages = filesMatching(
    "public",
    /\.(?:x?html?|s?css|sass|less|[cm]?[jt]sx?)$/i
  );
  assert.deepEqual(
    pages,
    [],
    "Move pages to app/features and register them in app/routes.ts"
  );
});

test("app code uses TypeScript and JSX pages use TSX", () => {
  const scripts = filesMatching("app", /\.(?:x?html?|[cm]?jsx?)$/i);
  assert.deepEqual(
    scripts,
    [],
    "Use TypeScript under app so type checking and ESLint cover the source"
  );
});

test("the dashboard owns all pages except the standalone login", () => {
  const dashboard = routes.find(
    (route) => route.file === "components/layout/dashboard-layout.tsx"
  );
  assert.ok(
    dashboard?.children?.length,
    "Register dashboard pages inside DashboardLayout"
  );
  for (const page of dashboard.children) {
    assert.match(
      page.file,
      /^features\/[^/]+\/routes\/.+\.tsx$/,
      "Keep page components in their feature's routes folder"
    );
  }
  const outside = routes.filter((route) => route !== dashboard);
  for (const route of outside) {
    assert.ok(
      route.path === "login" &&
        route.file === "features/auth/routes/login.tsx" &&
        !route.children,
      `Register ${route.file} inside DashboardLayout in app/routes.ts`
    );
  }
});

test("features use typed data and keep request values out of the console", async () => {
  for (const [source, rule] of [
    ["const row: any = {};", "@typescript-eslint/no-explicit-any"],
    ["console.error(error);", "no-console"],
  ]) {
    const [result] = await eslint.lintText(source, { filePath: feature });
    assert.ok(
      result.messages.some(
        ({ ruleId, severity }) => ruleId === rule && severity === 2
      )
    );
  }
});

test("feature lint rejects separate controls, palettes and navigation", async () => {
  const examples = [
    "<button>Save</button>",
    "<input />",
    "<select />",
    "<textarea />",
    '<a href="/campaigns/index.html">Campaigns</a>',
    "<a href={`/dashboard/${page}`}>Open</a>",
    '<style>{".page {}"}</style>',
    'import "./campaigns.css"',
    'import "./campaigns.css?inline"',
    'import * as Select from "@radix-ui/react-select"',
    '<div className="dark:bg-white" />',
    '<div className={cn("text-red-500")} />',
    "<div className={`px-4 ${name} hover:bg-blue-500/20`} />",
    '<div className="bg-[#153e38]" />',
    '<div style={{ color: "rgb(21, 62, 56)" }} />',
    '<path fill="#fff" />',
  ];
  for (const source of examples) {
    const [result] = await eslint.lintText(source, { filePath: feature });
    assert.ok(
      result.messages.some(
        ({ severity, ruleId }) =>
          severity === 2 &&
          (ruleId === "no-restricted-syntax" ||
            ruleId === "no-restricted-imports")
      ),
      source
    );
  }
});

test("feature lint allows shared controls, semantic HTML, chart tokens and external links", async () => {
  const [page] = await eslint.lintText(
    `
    import { Button } from "@/components/ui/button";
    <form className="bg-card text-foreground bg-opacity-50 w-[180px]">
      <input type="hidden" /><Button>Save</Button><output />
      <a href="https://example.org">Visit</a>
      <a href={link}>Destination</a>
      <div style={{ animationDuration: "300ms" }} />
      <path stroke="hsl(var(--chart-1))" />
    </form>
  `,
    { filePath: feature }
  );
  assert.deepEqual(page.messages, []);
  const [primitive] = await eslint.lintText("<button />", {
    filePath: "app/components/ui/button.tsx",
  });
  assert.deepEqual(primitive.messages, []);
});
