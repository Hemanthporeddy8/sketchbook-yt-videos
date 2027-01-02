export type CountryFillStyle =
  | "flag"
  | "red"
  | "blue"
  | "emerald"
  | "amber"
  | "purple";

export type VehicleKind = "jet" | "stealth" | "ship" | "missile";

export interface CountryData {
  /** Country display name */
  n: string;
  /** ISO-A2 code (e.g. US, CU, PL, IN) */
  c: string;
  /** Bounding box [minLon, minLat, maxLon, maxLat] */
  b?: number[];
  /** Centroid [lon, lat] */
  p: [number, number];
  /** Polygon rings [[[lon, lat], ...], ...] */
  r: [number, number][][];
}

export interface StateData {
  /** Subdivision code (ISO 3166-2 or adm1_code, e.g. US-TX, IN-MH) */
  id: string;
  /** State / province display name */
  n: string;
  /** Parent country display name */
  cn: string;
  /** Parent country ISO-A2 code (e.g. US, IN) */
  ci: string;
  /** Subdivision type (State, Province, Region, Territory...) */
  t: string;
  /** Centroid [lon, lat] */
  p: [number, number];
  /** Polygon rings [[[lon, lat], ...], ...] */
  r: [number, number][][];
}

export interface CountryHighlight {
  iso: string;
  name: string;
  style: CountryFillStyle;
  kind?: "country" | "state";
  countryIso?: string;
}

export interface FlightArc {
  id: string;
  fromLat: number;
  fromLon: number;
  toLat: number;
  toLon: number;
  fromLabel: string;
  toLabel: string;
  vehicle: VehicleKind;
  color: string;
  contrail: boolean;
}

export interface NewsCardOverlay {
  enabled: boolean;
  tag: string;
  source: string;
  headline: string;
  speakerName: string;
  avatarEmoji: string;
  customImageUrl?: string | null;
  position: "top-left" | "top-right" | "bottom-left" | "bottom-right";
}

export interface MapMarkerLabel {
  id: string;
  text: string;
  subtext?: string;
  lat: number;
  lon: number;
  color: string;
}

export interface GlobeCue {
  id: string;
  t: number;
  dur: number;
  title: string;
  lat: number;
  lon: number;
  distance: number;
  tilt: number;
  highlights: CountryHighlight[];
  arcs: FlightArc[];
  newsCard: NewsCardOverlay;
  mapLabels: MapMarkerLabel[];
  caption: string;
}

export interface GlobalProject {
  title: string;
  aspect: "9:16" | "16:9";
  duration: number;
  cues: GlobeCue[];
}
