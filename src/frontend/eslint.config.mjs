import typescript from "@typescript-eslint/eslint-plugin";
import parser from "@typescript-eslint/parser";

export default [{
  files: ["app/**/*.{ts,tsx}", "public/campaigns/**/*.mjs", "tests/**/*.mjs"],
  plugins: { "@typescript-eslint": typescript },
  languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
  rules: {
    "@typescript-eslint/no-explicit-any": "warn",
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
}];
