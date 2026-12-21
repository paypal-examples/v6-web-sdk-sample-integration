import js from "@eslint/js";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";
import { sharedConfig } from "../../../../eslint.shared.config.js";

export default defineConfig([
  {
    files: ["src/**/*.{js,mjs,cjs,ts,mts,cts}"],
    plugins: { js },
    extends: ["js/recommended"],
  },
  tseslint.configs.recommended,
  ...sharedConfig,
  globalIgnores(["src/dist/"]),
  {
    rules: {
      "max-params": ["error", 2],
    },
  },
]);
