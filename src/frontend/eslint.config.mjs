import typescript from "@typescript-eslint/eslint-plugin";
import parser from "@typescript-eslint/parser";

// Match static class names, including variants, without blocking sizes or opacity.
const palette = /(?:^|[\s:!])(?:bg|text|border|ring|fill|stroke|outline|from|via|to)-(?:white|black|(?!opacity-)[a-z]+-\d{2,3})\b/;
const color = /#[\da-fA-F]{3,8}\b|(?:rgba?|hsla?|oklch)\(\s*\.?\d/;
// ESLint selectors use slash as a delimiter. Match /path but leave //host alone.
const internalPath = /^\x2f(?!\x2f)/;
const hidden = "JSXAttribute[name.name='type'][value.value='hidden']";

export default [{
  files: ["app/**/*.{ts,tsx}", "tests/**/*.mjs"],
  plugins: { "@typescript-eslint": typescript },
  languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
  rules: {
    "@typescript-eslint/no-explicit-any": "error",
    "no-constant-binary-expression": "error",
    "no-dupe-else-if": "error",
    "no-duplicate-case": "error",
    "no-fallthrough": "error",
    "no-eval": "error",
    "no-new-func": "error",
    "no-unreachable": "error",
    "no-unsafe-finally": "error",
    "no-unsafe-optional-chaining": "error",
    "use-isnan": "error",
    "valid-typeof": "error"
  }
}, {
  files: ["app/{features,components,routes}/**/*.{ts,tsx}"],
  ignores: ["app/components/ui/**"],
  rules: {
    "no-console": "error",
    "no-restricted-imports": ["error", {
      patterns: [
        {
          group: ["@radix-ui/*"],
          message: "Import the shared control from @/components/ui."
        },
        {
          group: [
            "*.css", "*.scss", "*.less", "*.sass", "*.css?*",
            "!@/styles/grid-layout.css", "!react-grid-layout/css/styles.css"
          ],
          message: "Use Tailwind theme tokens. Keep shared styles in app/styles."
        }
      ]
    }],
    "no-restricted-syntax": ["error",
      {
        selector: "JSXOpeningElement[name.name=/^(button|select|textarea)$/], " +
          `JSXOpeningElement[name.name='input']:not(:has(${hidden}))`,
        message: "Use Button, Input, Select or Textarea from @/components/ui."
      },
      {
        selector: "JSXOpeningElement[name.name='style']",
        message: "Use the dashboard theme instead of a page stylesheet."
      },
      {
        selector: "JSXOpeningElement[name.name='a'] > JSXAttribute[name.name='href'] " +
          `:matches(Literal[value=${internalPath}], TemplateElement:first-child[value.raw=${internalPath}])`,
        message: "Use React Router Link for dashboard navigation."
      },
      {
        selector: "JSXAttribute[name.name='className'] " +
          `:matches(Literal[value=${palette}], TemplateElement[value.raw=${palette}])`,
        message: "Use theme utilities such as bg-card, text-foreground or text-success."
      },
      {
        selector: "JSXAttribute[name.name=/^(className|style|color|fill|stroke)$/] " +
          `:matches(Literal[value=${color}], TemplateElement[value.raw=${color}])`,
        message: "Use a theme token for colors, including hsl(var(--chart-1)) for charts."
      }
    ]
  }
}];
