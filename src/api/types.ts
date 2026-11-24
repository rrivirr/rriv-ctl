export interface IdRequest {
  id: string;
}

export interface ContextNameRequest {
  contextName: string;
}

export interface Context {
  id: string;
  name: string;
  accountId: string;
  startedAt: string;
  endedAt: string;
  Account?: {
    id: string;
    email: string;
  };
}

export interface DeviceContextRequest {
  contextId: string;
  deviceId: string;
}
export interface DeviceContext {
  id: string;
  deviceId: string;
  contextId: string;
  assignedDeviceName: string;
  startedAt: string;
  endedAt: string;
}

export interface Device {
  id: string;
  serialNumber: string;
  uniqueName: string;
  createdAt: string;
  DeviceContext: {
    assignedDeviceName: string;
    Context: { name: string; id: string };
  }[];
  DeviceEuis: { eui: string }[];
}

export interface Driver {
  id: string;
  name: string;
  validation: object;
  createdAt: string;
  creator: {
    firstName: string;
    lastName: string;
  };
}

export interface CreateDataloggerConfigDto {
  singlePropertyChange: boolean;
  config: object;
  createdAt: string;
  dataloggerDriverId: string;
  name: string;
  deviceId: string;
  contextId: string;
}

export interface CreateSensorConfigDto {
  singlePropertyChange: boolean;
  config: object;
  createdAt: string;
  sensorDriverId: string;
  name: string;
  deviceId: string;
  contextId: string;
}

export interface DeactivateSensorConfigDto {
  name: string;
  deviceId: string;
  contextId: string;
  deactivatedAt: string;
}
