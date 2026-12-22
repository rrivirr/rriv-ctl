import { sendCommands } from "../../infra/send-commands.ts";
import { waitForReady } from "../../infra/wait-for-ready.ts";
import { DefaultObject } from "../../types.ts";
import { uploadConfig } from "./config.service.ts";
import {
  applyDeviceConfig,
  DATALOGGER_RESET_COMMAND,
  DATALOGGER_RESET_TIMEOUT_MS,
  splitDeviceConfig,
  uploadDeviceConfig,
} from "./device-config.service.ts";

jest.mock("../../infra/send-commands.ts", () => ({ sendCommands: jest.fn() }));
jest.mock("../../infra/wait-for-ready.ts", () => ({ waitForReady: jest.fn() }));
jest.mock("./config.service.ts", () => ({ uploadConfig: jest.fn() }));

const sendCommandsMock = sendCommands as jest.MockedFunction<
  typeof sendCommands
>;
const waitForReadyMock = waitForReady as jest.MockedFunction<
  typeof waitForReady
>;
const uploadConfigMock = uploadConfig as jest.MockedFunction<
  typeof uploadConfig
>;

const sampleDeviceConfig = {
  extra_top_level_field: "ignored",
  datalogger: {
    object: "wrong-object",
    action: "wrong-action",
    mode: "interactive",
    site_name: "site1",
    logger_name: "Logger2",
    sleep_interval: 65535,
    start_up_delay: 0,
    enable_telemetry: true,
    interactive_logging: false,
    bursts_per_measurement_cycle: 1,
  },
  sensors: [
    {
      object: "wrong-object",
      action: "wrong-action",
      id: "aht01",
      type: "aht20",
      wait_time: 1,
    },
    {
      id: "methan",
      b: 1,
      m: 1,
      type: "generic_analog",
      adc_select: "external",
      sensor_port: 3,
    },
  ],
};

describe("Device config service", () => {
  describe("splitDeviceConfig", () => {
    it("splits datalogger and sensor payloads and strips object/action", () => {
      const split = splitDeviceConfig(sampleDeviceConfig);

      expect(split.datalogger).toEqual({
        object: "datalogger",
        mode: "interactive",
        site_name: "site1",
        logger_name: "Logger2",
        sleep_interval: 65535,
        start_up_delay: 0,
        enable_telemetry: true,
        interactive_logging: false,
        bursts_per_measurement_cycle: 1,
      });
      expect(split.sensors).toEqual([
        {
          object: "sensor",
          id: "aht01",
          type: "aht20",
          wait_time: 1,
        },
        {
          object: "sensor",
          id: "methan",
          b: 1,
          m: 1,
          type: "generic_analog",
          adc_select: "external",
          sensor_port: 3,
        },
      ]);
      expect(split.datalogger).not.toHaveProperty("action");
      expect(split.sensors[0]).not.toHaveProperty("action");
    });

    it("allows an empty sensors array", () => {
      const split = splitDeviceConfig({
        datalogger: { mode: "interactive" },
        sensors: [],
      });

      expect(split.sensors).toEqual([]);
    });

    it.each([null, [], "string", 42])(
      "rejects a non-object top-level config: %p",
      (config) => {
        expect(() => splitDeviceConfig(config)).toThrow(
          "device config must be a JSON object",
        );
      },
    );

    it("requires a datalogger object", () => {
      expect(() => splitDeviceConfig({ sensors: [] })).toThrow(
        "device config must include a datalogger object",
      );
      expect(() =>
        splitDeviceConfig({ datalogger: [], sensors: [] }),
      ).toThrow("device config must include a datalogger object");
    });

    it("requires a sensors array", () => {
      expect(() => splitDeviceConfig({ datalogger: {} })).toThrow(
        "device config must include a sensors array",
      );
      expect(() =>
        splitDeviceConfig({ datalogger: {}, sensors: {} }),
      ).toThrow("device config must include a sensors array");
    });

    it("rejects non-object sensor entries", () => {
      expect(() =>
        splitDeviceConfig({ datalogger: {}, sensors: [null] }),
      ).toThrow("each sensor must be an object");
    });

    it("rejects missing or invalid sensor ids", () => {
      expect(() =>
        splitDeviceConfig({ datalogger: {}, sensors: [{}] }),
      ).toThrow("each sensor must have a non-empty string id");
      expect(() =>
        splitDeviceConfig({ datalogger: {}, sensors: [{ id: "" }] }),
      ).toThrow("each sensor must have a non-empty string id");
      expect(() =>
        splitDeviceConfig({ datalogger: {}, sensors: [{ id: 123 }] }),
      ).toThrow("each sensor must have a non-empty string id");
    });

    it("rejects sensor ids longer than 6 characters", () => {
      expect(() =>
        splitDeviceConfig({
          datalogger: {},
          sensors: [{ id: "toolong1" }],
        }),
      ).toThrow("sensor id cannot be longer than 6 characters: toolong1");
    });

    it("rejects duplicate sensor ids", () => {
      expect(() =>
        splitDeviceConfig({
          datalogger: {},
          sensors: [{ id: "aht01" }, { id: "aht01" }],
        }),
      ).toThrow("duplicate sensor id: aht01");
    });
  });

  describe("applyDeviceConfig", () => {
    it("resets, waits for ready, then writes datalogger and sensors in order", async () => {
      const events: string[] = [];
      const split = splitDeviceConfig(sampleDeviceConfig);
      const appliedDatalogger = {
        mode: "interactive",
        site_name: "site1",
      };
      const appliedSensors: DefaultObject[] = [
        { id: "aht01", type: "aht20", wait_time: 1 },
        {
          id: "methan",
          type: "generic_analog",
          adc_select: "external",
          sensor_port: 3,
          m: 1,
          b: 1,
        },
      ];

      sendCommandsMock.mockImplementation((commands) => {
        const command = commands[0];
        events.push(`send:${command}`);
        if (command === DATALOGGER_RESET_COMMAND) {
          return Promise.resolve([
            { message: "datalogger reset, restarting" },
          ]);
        }
        const payload = JSON.parse(command);
        if (payload.object === "datalogger") {
          return Promise.resolve([appliedDatalogger]);
        }
        return Promise.resolve([
          appliedSensors.find((sensor) => sensor.id === payload.id) || {},
        ]);
      });
      waitForReadyMock.mockImplementation(() => {
        events.push("waitForReady");
        return Promise.resolve();
      });

      const applied = await applyDeviceConfig(split);

      expect(events).toEqual([
        `send:${DATALOGGER_RESET_COMMAND}`,
        "waitForReady",
        `send:${JSON.stringify({ ...split.datalogger, action: "set" })}`,
        `send:${JSON.stringify({ ...split.sensors[0], action: "set" })}`,
        `send:${JSON.stringify({ ...split.sensors[1], action: "set" })}`,
      ]);
      expect(sendCommandsMock).toHaveBeenNthCalledWith(
        1,
        [DATALOGGER_RESET_COMMAND],
        false,
        undefined,
        DATALOGGER_RESET_TIMEOUT_MS,
      );
      expect(sendCommandsMock).toHaveBeenNthCalledWith(
        2,
        [JSON.stringify({ ...split.datalogger, action: "set" })],
        false,
      );
      expect(sendCommandsMock).toHaveBeenNthCalledWith(
        3,
        [JSON.stringify({ ...split.sensors[0], action: "set" })],
        false,
      );
      expect(sendCommandsMock).toHaveBeenNthCalledWith(
        4,
        [JSON.stringify({ ...split.sensors[1], action: "set" })],
        false,
      );
      expect(applied).toEqual({
        datalogger: appliedDatalogger,
        sensors: appliedSensors,
      });
    });

    it("stops and rejects when a sensor write fails", async () => {
      const events: string[] = [];
      const split = splitDeviceConfig(sampleDeviceConfig);

      sendCommandsMock.mockImplementation((commands) => {
        const command = commands[0];
        events.push(command);
        if (command === DATALOGGER_RESET_COMMAND) {
          return Promise.resolve([
            { message: "datalogger reset, restarting" },
          ]);
        }
        const payload = JSON.parse(command);
        if (payload.object === "sensor" && payload.id === "aht01") {
          return Promise.reject(new Error("Command failed: sensor rejected"));
        }
        return Promise.resolve([{ ok: true }]);
      });
      waitForReadyMock.mockResolvedValue(undefined);

      await expect(applyDeviceConfig(split)).rejects.toThrow(
        "Command failed: sensor rejected",
      );

      expect(events).toEqual([
        DATALOGGER_RESET_COMMAND,
        JSON.stringify({ ...split.datalogger, action: "set" }),
        JSON.stringify({ ...split.sensors[0], action: "set" }),
      ]);
    });
  });

  describe("uploadDeviceConfig", () => {
    it("uploads the applied datalogger and each applied sensor with object set", async () => {
      const applied = {
        datalogger: { mode: "interactive", site_name: "site1" },
        sensors: [
          { id: "aht01", type: "aht20" },
          { id: "methan", type: "generic_analog" },
        ],
      };
      uploadConfigMock.mockResolvedValue(undefined);

      await uploadDeviceConfig(applied);

      expect(uploadConfigMock).toHaveBeenNthCalledWith(1, {
        mode: "interactive",
        site_name: "site1",
        object: "datalogger",
      });
      expect(uploadConfigMock).toHaveBeenNthCalledWith(2, {
        id: "aht01",
        type: "aht20",
        object: "sensor",
      });
      expect(uploadConfigMock).toHaveBeenNthCalledWith(3, {
        id: "methan",
        type: "generic_analog",
        object: "sensor",
      });
    });
  });
});
