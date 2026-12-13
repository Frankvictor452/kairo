import { cpSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
const sdk = dirname(
  createRequire(import.meta.url).resolve("@zama-fhe/relayer-sdk/bundle"),
);
cpSync(
  join(sdk, "bundle", "relayer-sdk-js.js"),
  "public/zama/relayer-sdk-js.js",
);
cpSync(join(sdk, "LICENSE"), "public/zama/LICENSE");
// Relayer 0.4.1 requests these three resources at absolute paths.
for (const file of ["tfhe_bg.wasm", "kms_lib_bg.wasm", "workerHelpers.js"])
  cpSync(join(sdk, "bundle", file), join("public", file));
