import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function parseEnvFile(filePath: string): Record<string, string> {
  const values: Record<string, string> = {};
  const text = readFileSync(filePath, "utf8");

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const separator = line.indexOf("=");
    if (separator === -1) {
      continue;
    }

    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (key) {
      values[key] = value;
    }
  }

  return values;
}

let loaded = false;

export function loadLocalEnv(): void {
  if (loaded) {
    return;
  }
  loaded = true;

  const merged: Record<string, string> = {};
  for (const name of [".env", ".env.local"]) {
    const filePath = resolve(process.cwd(), name);
    if (!existsSync(filePath)) {
      continue;
    }
    Object.assign(merged, parseEnvFile(filePath));
  }

  for (const [key, value] of Object.entries(merged)) {
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}
