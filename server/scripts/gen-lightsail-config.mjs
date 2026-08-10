#!/usr/bin/env node
/**
 * Generates Lightsail deployment config from a dotenv file.
 *
 * Usage:
 *   node scripts/gen-lightsail-config.mjs <image-ref> [env-file]
 *
 * Example:
 *   node scripts/gen-lightsail-config.mjs :aurax-server.aurax.1
 *
 * Writes containers.json + public-endpoint.json next to the env file.
 * Both contain live secrets -- they are gitignored, and should be deleted
 * once `aws lightsail create-container-deployment` has succeeded.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const CONTAINER_NAME = "aurax";
const PORT = "5000";

const [imageRef, envFileArg] = process.argv.slice(2);

if (!imageRef) {
  console.error("error: missing <image-ref>");
  console.error("  the reference printed by `aws lightsail push-container-image`,");
  console.error("  e.g. :aurax-server.aurax.1");
  process.exit(1);
}

if (!imageRef.startsWith(":")) {
  console.error(`error: image ref "${imageRef}" should start with ':'`);
  console.error("  use the Lightsail reference, not the local docker tag");
  process.exit(1);
}

const envFile = resolve(envFileArg ?? ".env.production");
const outDir = dirname(envFile);

const environment = {};
for (const rawLine of readFileSync(envFile, "utf8").split(/\r?\n/)) {
  const line = rawLine.trim();
  if (!line || line.startsWith("#")) continue;

  const eq = line.indexOf("=");
  if (eq === -1) continue;

  const key = line.slice(0, eq).trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

  let value = line.slice(eq + 1).trim();
  // strip matched surrounding quotes; Lightsail wants raw values
  if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value.at(-1) === value[0]) {
    value = value.slice(1, -1);
  }

  environment[key] = value;
}

// PORT must agree with the Dockerfile's EXPOSE and the public endpoint below.
if (environment.PORT && environment.PORT !== PORT) {
  console.error(`error: PORT in ${envFile} is ${environment.PORT}, expected ${PORT}`);
  console.error("  update PORT, the Dockerfile EXPOSE, and this script together");
  process.exit(1);
}
environment.PORT = PORT;
environment.NODE_ENV = "production";

const containers = {
  [CONTAINER_NAME]: {
    image: imageRef,
    ports: { [PORT]: "HTTP" },
    environment,
  },
};

const publicEndpoint = {
  containerName: CONTAINER_NAME,
  containerPort: Number(PORT),
  healthCheck: {
    path: "/",
    successCodes: "200-499",
    intervalSeconds: 10,
    timeoutSeconds: 5,
    healthyThreshold: 2,
    unhealthyThreshold: 3,
  },
};

writeFileSync(resolve(outDir, "containers.json"), JSON.stringify(containers, null, 2) + "\n");
writeFileSync(resolve(outDir, "public-endpoint.json"), JSON.stringify(publicEndpoint, null, 2) + "\n");

const empty = Object.entries(environment)
  .filter(([, v]) => v === "")
  .map(([k]) => k);

console.log(`wrote containers.json (${Object.keys(environment).length} env vars) + public-endpoint.json`);
if (empty.length) {
  console.log(`warning: ${empty.length} var(s) have empty values: ${empty.join(", ")}`);
}
