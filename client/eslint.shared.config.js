import eslintPluginUnicorn from "eslint-plugin-unicorn";

/**
ESLint config shared by every client sample (plain JavaScript and
TypeScript). It is the unicorn recommended config plus the few overrides
below. Import it from a sample's own `eslint.config.js`.
*/
export const sharedConfig = [
  eslintPluginUnicorn.configs.recommended,
  {
    rules: {
      // Samples use `window.paypal` to match the docs.
      "unicorn/prefer-global-this": "off",
      "unicorn/filename-case": [
        "error",
        { cases: { camelCase: true, pascalCase: true } },
      ],
    },
  },
];
