export type ParkingStatus =
  | "free_while_charging"
  | "conditional"
  | "paid_parking"
  | "unknown";

export type OperationalStatus = "operational" | "offline" | "unknown";

export interface ConnectorInfo {
  type: string;
  powerKw: number | null;
  quantity: number;
}

export interface ChargerStation {
  id: string;
  name: string;
  operator: string;
  address: string;
  lat: number;
  lon: number;
  distanceKm: number;
  maxPowerKw: number | null;
  totalConnectors: number;
  inUseConnectors: number | null;
  operationalStatus: OperationalStatus;
  statusLabel: string;
  connectors: ConnectorInfo[];
  usageCost: string | null;
  parkingStatus: ParkingStatus;
  parkingReason: string;
  maxStay: string | null;
  accessNotes: string | null;
  source: "ocm" | "osm" | "ocm+osm";
}

export interface KVStore {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface Env {
  OCM_API_KEY?: string;
  TOMTOM_API_KEY?: string;
  DASHBOARD_STATE?: KVStore;
}
