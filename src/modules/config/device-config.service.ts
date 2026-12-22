import { sendCommands } from "../../infra/send-commands.ts";
import { waitForReady } from "../../infra/wait-for-ready.ts";
import { writeConfigToDevice } from "../../infra/write-config-to-device.ts";
import { DefaultObject } from "../../types.ts";
import { uploadConfig } from "./config.service.ts";

export const DATALOGGER_RESET_TIMEOUT_MS = 15000;

export const DATALOGGER_RESET_COMMAND = JSON.stringify({
  object: "datalogger",
  action: "reset",
});

export interface SplitDeviceConfig {
  datalogger: DefaultObject;
  sensors: DefaultObject[];
}

export interface AppliedDeviceConfig {
  datalogger: DefaultObject;
  sensors: DefaultObject[];
}

const isPlainObject = (value: unknown): value is DefaultObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const stripObjectAndAction = (value: DefaultObject): DefaultObject => {
  const { object: _object, action: _action, ...rest } = value;
  return rest;
};

export const splitDeviceConfig = (fileConfig: unknown): SplitDeviceConfig => {
  if (!isPlainObject(fileConfig)) {
    throw new Error("device config must be a JSON object");
  }

  if (!isPlainObject(fileConfig.datalogger)) {
    throw new Error("device config must include a datalogger object");
  }

  if (!Array.isArray(fileConfig.sensors)) {
    throw new Error("device config must include a sensors array");
  }

  const datalogger: DefaultObject = {
    object: "datalogger",
    ...stripObjectAndAction(fileConfig.datalogger),
  };

  const seenIds = new Set<string>();
  const sensors: DefaultObject[] = [];

  for (const rawSensor of fileConfig.sensors) {
    if (!isPlainObject(rawSensor)) {
      throw new Error("each sensor must be an object");
    }

    const id = rawSensor.id;
    if (typeof id !== "string" || id.length === 0) {
      throw new Error("each sensor must have a non-empty string id");
    }
    if (id.length > 6) {
      throw new Error(`sensor id cannot be longer than 6 characters: ${id}`);
    }
    if (seenIds.has(id)) {
      throw new Error(`duplicate sensor id: ${id}`);
    }
    seenIds.add(id);

    sensors.push({
      object: "sensor",
      ...stripObjectAndAction(rawSensor),
    });
  }

  return { datalogger, sensors };
};

export const applyDeviceConfig = async (
  config: SplitDeviceConfig,
): Promise<AppliedDeviceConfig> => {
  await sendCommands(
    [DATALOGGER_RESET_COMMAND],
    false,
    undefined,
    DATALOGGER_RESET_TIMEOUT_MS,
  );
  await waitForReady();

  const datalogger = await writeConfigToDevice(config.datalogger);
  const sensors: DefaultObject[] = [];

  for (const sensor of config.sensors) {
    sensors.push(await writeConfigToDevice(sensor));
  }

  return { datalogger, sensors };
};

export const uploadDeviceConfig = async (
  appliedConfig: AppliedDeviceConfig,
): Promise<void> => {
  await uploadConfig({ ...appliedConfig.datalogger, object: "datalogger" });
  for (const sensor of appliedConfig.sensors) {
    await uploadConfig({ ...sensor, object: "sensor" });
  }
};
