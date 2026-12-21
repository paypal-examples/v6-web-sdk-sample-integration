import js from "@eslint/js";
import globals from "globals";
import { defineConfig, globalIgnores } from "eslint/config";
import { sharedConfig } from "./eslint.shared.config.js";

// The React and TypeScript samples have their own ESLint config and `lint`
// script, so they are ignored here and linted through their own `npm run lint`.
export default defineConfig([
  globalIgnores([
    "**/node_modules/",
    "**/dist/",
    "prebuiltPages/react/",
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
        // Provided by third-party <script> tags
        ApplePaySession: "readonly",
        google: "readonly",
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
    // These scripts share top-level variables and functions across files that
    // are loaded by separate <script> tags.
    files: ["components/fastlane/**/*.js"],
    rules: { "no-undef": "off" },
  },
  {
    files: ["**/*.config.js"],
    languageOptions: { sourceType: "module", globals: globals.node },
  },
]);
