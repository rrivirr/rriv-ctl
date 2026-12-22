import * as fs from "fs";
import { getActiveUser } from "../../util/get-logged-in-user.ts";
import { oraPromise } from "../../util/ora-promise.ts";
import {
  applyDeviceConfig,
  splitDeviceConfig,
  uploadDeviceConfig,
} from "../../modules/config/device-config.service.ts";
import { setAction } from "./action.ts";

jest.mock("fs", () => ({
  __esModule: true,
  readFileSync: jest.fn(),
}));
jest.mock("../../modules/config/device-config.service.ts", () => ({
  splitDeviceConfig: jest.fn(),
  applyDeviceConfig: jest.fn(),
  uploadDeviceConfig: jest.fn(),
}));
jest.mock("../../util/get-logged-in-user.ts", () => ({
  getActiveUser: jest.fn(),
}));
jest.mock("../../util/ora-promise.ts", () => ({
  oraPromise: jest.fn(),
}));
jest.mock("../../util/debug-logger.ts", () => ({
  logAsDebug: jest.fn(),
}));
jest.mock("../../infra/write-config-to-device.ts", () => ({
  writeConfigToDevice: jest.fn(),
}));
jest.mock("../../modules/config/config.service.ts", () => ({
  uploadConfig: jest.fn(),
}));

const readFileSyncMock = fs.readFileSync as jest.MockedFunction<
  typeof fs.readFileSync
>;
const getActiveUserMock = getActiveUser as jest.MockedFunction<
  typeof getActiveUser
>;
const oraPromiseMock = oraPromise as jest.MockedFunction<typeof oraPromise>;
const splitDeviceConfigMock = splitDeviceConfig as jest.MockedFunction<
  typeof splitDeviceConfig
>;
const applyDeviceConfigMock = applyDeviceConfig as jest.MockedFunction<
  typeof applyDeviceConfig
>;
const uploadDeviceConfigMock = uploadDeviceConfig as jest.MockedFunction<
  typeof uploadDeviceConfig
>;

describe("setAction device", () => {
  const fileConfig = {
    datalogger: { mode: "interactive" },
    sensors: [{ id: "aht01", type: "aht20" }],
  };
  const splitConfig = {
    datalogger: { object: "datalogger", mode: "interactive" },
    sensors: [{ object: "sensor", id: "aht01", type: "aht20" }],
  };
  const appliedConfig = {
    datalogger: { mode: "interactive" },
    sensors: [{ id: "aht01", type: "aht20" }],
  };

  beforeEach(() => {
    readFileSyncMock.mockReturnValue(
      Buffer.from(JSON.stringify(fileConfig)) as never,
    );
    splitDeviceConfigMock.mockReturnValue(splitConfig);
    applyDeviceConfigMock.mockResolvedValue(appliedConfig);
    uploadDeviceConfigMock.mockResolvedValue(undefined);
    oraPromiseMock.mockImplementation((callback) => callback());
  });

  it("splits, applies, and uploads the device config", async () => {
    const events: string[] = [];
    getActiveUserMock.mockReturnValue({
      device: { id: "device-id" },
    } as never);
    oraPromiseMock.mockImplementation((callback) => {
      events.push("ora");
      return callback();
    });
    applyDeviceConfigMock.mockImplementation(() => {
      events.push("apply");
      return Promise.resolve(appliedConfig);
    });
    uploadDeviceConfigMock.mockImplementation(() => {
      events.push("upload");
      return Promise.resolve();
    });
    const consoleLogSpy = jest
      .spyOn(console, "log")
      .mockImplementation(() => undefined);

    await setAction("device", "", "", "", { file: "device.json" });

    expect(readFileSyncMock).toHaveBeenCalledWith("device.json");
    expect(splitDeviceConfigMock).toHaveBeenCalledWith(fileConfig);
    expect(applyDeviceConfigMock).toHaveBeenCalledWith(splitConfig);
    expect(uploadDeviceConfigMock).toHaveBeenCalledWith(appliedConfig);
    expect(events).toEqual(["ora", "apply", "ora", "upload"]);
    expect(consoleLogSpy).toHaveBeenCalledWith(
      "config applied to device successfully",
    );
    consoleLogSpy.mockRestore();
  });

  it("skips upload for guest devices", async () => {
    getActiveUserMock.mockReturnValue({
      device: { id: "guest" },
    } as never);
    const consoleLogSpy = jest
      .spyOn(console, "log")
      .mockImplementation(() => undefined);

    await setAction("device", "", "", "", { file: "device.json" });

    expect(applyDeviceConfigMock).toHaveBeenCalledWith(splitConfig);
    expect(uploadDeviceConfigMock).not.toHaveBeenCalled();
    consoleLogSpy.mockRestore();
  });

  it("requires a file", async () => {
    await expect(setAction("device", "", "", "", {})).rejects.toThrow(
      "set device requires a file (-f <file>)",
    );
    expect(readFileSyncMock).not.toHaveBeenCalled();
  });

  it("does not upload when applying to the board fails", async () => {
    getActiveUserMock.mockReturnValue({
      device: { id: "device-id" },
    } as never);
    applyDeviceConfigMock.mockRejectedValue(new Error("board failed"));
    const consoleLogSpy = jest
      .spyOn(console, "log")
      .mockImplementation(() => undefined);

    await expect(
      setAction("device", "", "", "", { file: "device.json" }),
    ).rejects.toThrow("board failed");

    expect(uploadDeviceConfigMock).not.toHaveBeenCalled();
    consoleLogSpy.mockRestore();
  });
});
