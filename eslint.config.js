import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["web-ext-artifacts/"] },
  js.configs.recommended,
  {
    files: ["*.js"],
    languageOptions: { globals: { ...globals.browser, ...globals.webextensions } },
  },
  {
    files: ["eslint.config.js", "tests/**/*.js"],
    languageOptions: { globals: globals.node },
  },
];
