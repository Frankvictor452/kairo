import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";
export default defineConfig([
  ...next,
  ...ts,
  { settings: { next: { rootDir: "apps/web/" } } },
  globalIgnores([
    "apps/web/public/zama/**",
    "apps/web/public/workerHelpers.js",
    "**/.next/**",
    "**/next-env.d.ts",
    "chain/{artifacts,cache,fhevmTemp}/**",
  ]),
]);
