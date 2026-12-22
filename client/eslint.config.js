import js from "@eslint/js";
import globals from "globals";
import { defineConfig, globalIgnores } from "eslint/config";
import { sharedConfig } from "./eslint.shared.config.js";

// Only the paypalPayments samples are linted for now. Every other component
// is ignored until it is updated to the same patterns in a future PR.
//
// The TypeScript sample has its own ESLint config and `lint` script, so it is
// ignored here and linted through its own `npm run lint`.
export default defineConfig([
  globalIgnores([
    "**/node_modules/",
    "**/dist/",
    "shared/",
    "prebuiltPages/",
    "components/**/*",
    "!components/paypalPayments/**",
    "components/paypalPayments/oneTimePayment/typescript/",
  ]),
  {
    files: ["**/*.js"],
    plugins: { js },
    extends: ["js/recommended"],
    languageOptions: {
      // Samples are plain browser scripts loaded with <script> tags.
      sourceType: "script",
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      // Top-level functions such as onPayPalWebSdkLoaded() are called from
      // inline HTML attributes, so only check unused variables in local scopes.
      "no-unused-vars": [
        "error",
        { vars: "local", argsIgnorePattern: "^_", caughtErrors: "none" },
      ],
    },
  },
  ...sharedConfig,
  {
    files: ["**/*.config.js"],
    languageOptions: { sourceType: "module", globals: globals.node },
  },
]);
