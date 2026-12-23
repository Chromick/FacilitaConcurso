import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".tmp-parser-test/**",
    ".tmp-prova-test/**",
    ".tmp-simulado-test/**",
    ".tmp-catalogo-test/**",
    ".tmp-srs-test/**",
    ".tmp-perfil-test/**",
  ]),
]);

export default eslintConfig;
