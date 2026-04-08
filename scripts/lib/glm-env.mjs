/**
 * Copyright 2026 Sendbird, Inc.
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const DEFAULT_GLM_MODEL = "glm-5.1";
const ZAI_ENV_BASENAME = ".zai.env";
const ZAI_API_BASE_URL = "https://api.z.ai/api/anthropic";
const API_TIMEOUT_MS = "3000000";

function displayEnvPath(envPath) {
  const homeDir = os.homedir();
  if (envPath.startsWith(`${homeDir}${path.sep}`)) {
    return `~/${path.relative(homeDir, envPath).replace(/\\/g, "/")}`;
  }
  return envPath;
}

function normalizeValue(value) {
  const trimmed = String(value ?? "").trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function getZaiEnvPath(homeDir = os.homedir()) {
  return path.join(homeDir, ZAI_ENV_BASENAME);
}

export function parseEnvFile(text) {
  const values = {};
  for (const rawLine of String(text ?? "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const normalizedLine = line.startsWith("export ") ? line.slice("export ".length) : line;
    const separatorIndex = normalizedLine.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }

    const key = normalizedLine.slice(0, separatorIndex).trim();
    if (!key) {
      continue;
    }

    values[key] = normalizeValue(normalizedLine.slice(separatorIndex + 1));
  }
  return values;
}

export function loadZaiEnv(homeDir = os.homedir()) {
  const envPath = getZaiEnvPath(homeDir);
  const displayPath = displayEnvPath(envPath);

  if (!fs.existsSync(envPath)) {
    throw new Error(`missing ${displayPath}`);
  }

  const parsed = parseEnvFile(fs.readFileSync(envPath, "utf8"));
  const apiKey = parsed.ZAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(`ZAI_API_KEY is not set in ${displayPath}`);
  }

  return {
    envPath,
    displayPath,
    apiKey,
  };
}

export function getGlmAuthStatus(homeDir = os.homedir()) {
  try {
    const { displayPath } = loadZaiEnv(homeDir);
    return {
      available: true,
      loggedIn: true,
      detail: `loaded ${displayPath}`,
    };
  } catch (error) {
    return {
      available: true,
      loggedIn: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

export function buildGlmClaudeEnv(options = {}) {
  const { homeDir = os.homedir(), model = DEFAULT_GLM_MODEL } = options;
  const { apiKey, displayPath } = loadZaiEnv(homeDir);

  return {
    displayPath,
    env: {
      ANTHROPIC_AUTH_TOKEN: apiKey,
      ANTHROPIC_BASE_URL: ZAI_API_BASE_URL,
      API_TIMEOUT_MS,
      ANTHROPIC_DEFAULT_OPUS_MODEL: model,
      ANTHROPIC_DEFAULT_SONNET_MODEL: model,
      ANTHROPIC_DEFAULT_HAIKU_MODEL: model,
    },
  };
}
