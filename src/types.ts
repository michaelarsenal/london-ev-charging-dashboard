export type ParkingStatus =
  | "free_while_charging"
  | "conditional"
  | "paid_parking"
  | "unknown";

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
  connectors: ConnectorInfo[];
  usageCost: string | null;
  parkingStatus: ParkingStatus;
  parkingReason: string;
  maxStay: string | null;
  accessNotes: string | null;
  source: "ocm" | "osm" | "ocm+osm";
}

export interface Env {
  OCM_API_KEY?: string;
}
