import { readFileSync } from "node:fs";
import { yellow } from "yoctocolors";

export const PLATFORM_SUPPORT_WARNING =
  "Note: rrivctl may not be completely supported on this platform. See https://rriv.org/unsupported";

const OS_RELEASE_PATH = "/etc/os-release";

export interface PlatformSupportOptions {
  platform?: NodeJS.Platform | string;
  readOsRelease?: () => string | null;
}

export const isDebianBasedOsRelease = (osRelease: string): boolean => {
  let id = "";
  let idLike = "";

  for (const rawLine of osRelease.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    if (key !== "ID" && key !== "ID_LIKE") {
      continue;
    }

    let value = line.slice(separatorIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    value = value.toLowerCase();

    if (key === "ID") {
      id = value;
    } else {
      idLike = value;
    }
  }

  if (id === "debian") {
    return true;
  }

  return idLike.split(/\s+/).includes("debian");
};

const readOsReleaseFile = (): string | null => {
  try {
    return readFileSync(OS_RELEASE_PATH, "utf-8");
  } catch {
    return null;
  }
};

export const getPlatformSupportWarning = ({
  platform = process.platform,
  readOsRelease: readOsReleaseContent = readOsReleaseFile,
}: PlatformSupportOptions = {}): string | null => {
  if (platform === "darwin") {
    return null;
  }

  if (platform === "linux") {
    const osRelease = readOsReleaseContent();
    if (osRelease !== null && isDebianBasedOsRelease(osRelease)) {
      return null;
    }
    return PLATFORM_SUPPORT_WARNING;
  }

  return PLATFORM_SUPPORT_WARNING;
};

export const printPlatformSupportWarning = (
  options: PlatformSupportOptions = {},
): void => {
  const warning = getPlatformSupportWarning(options);
  if (warning) {
    console.error(yellow(warning));
  }
};
