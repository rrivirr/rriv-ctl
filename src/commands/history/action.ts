import {
  listConfigHistory,
  getConfigHistoryAtTime,
  applyConfigHistory,
} from "../../modules/config/config-history.service.ts";
import { Resource } from "../../types.ts";
import { oraPromise } from "../../util/ora-promise.ts";

const validateSensorId = (object: string, sensorId?: string) => {
  if (object === "sensor" && !sensorId) {
    throw new Error("sensor id is required");
  }
};

const INVALID_DATETIME_MESSAGE =
  "invalid datetime: expected YYYY-MM-DDTHH:MM or YYYY:MM:DDTHH:MM";

export const refactorDatetime = (datetime?: string) => {
  if (!datetime) {
    const now = new Date();
    return new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      0,
      0,
      0,
      0,
    ).toISOString();
  }

  const match = datetime
    .trim()
    .match(/^(\d{4})[-:](\d{1,2})[-:](\d{1,2})(?:T(\d{1,2}):(\d{1,2}))?$/);
  if (!match) {
    throw new Error(INVALID_DATETIME_MESSAGE);
  }

  const [, yearValue, monthValue, dayValue, hourValue, minuteValue] = match;
  const year = Number(yearValue);
  const month = Number(monthValue);
  const day = Number(dayValue);
  const hour = hourValue === undefined ? 0 : Number(hourValue);
  const minute = minuteValue === undefined ? 0 : Number(minuteValue);
  const date = new Date(year, month - 1, day, hour, minute, 0, 0);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== minute
  ) {
    throw new Error(INVALID_DATETIME_MESSAGE);
  }

  return date.toISOString();
};

export const getAction = async (
  object: Resource,
  deviceIdentifier: string,
  datetime: string,
  options: any,
) => {
  const { sensorId } = options;
  validateSensorId(object, sensorId);
  await oraPromise(() =>
    getConfigHistoryAtTime({
      deviceIdentifier,
      sensorId,
      resource: object,
      datetime: refactorDatetime(datetime),
    }),
  );
};

export const applyAction = async (
  object: Resource,
  datetime: string,
  deviceIdentifier: string,
  options: any,
) => {
  const { sensorId } = options;
  validateSensorId(object, sensorId);
  await oraPromise(() =>
    applyConfigHistory({
      deviceIdentifier,
      sensorId,
      resource: object,
      datetime: refactorDatetime(datetime),
    }),
  );
};

export const listAction = async (
  object: Resource,
  deviceIdentifier: string,
  options: any,
) => {
  const { number, sensorId } = options;
  if (number && !+number) {
    throw new Error("Not a valid number");
  }
  validateSensorId(object, sensorId);

  await oraPromise(() =>
    listConfigHistory({
      deviceIdentifier,
      sensorId,
      limit: number,
      resource: object,
    }),
  );
};
