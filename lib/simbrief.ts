export type DashboardValue = string | number | null;

export type DashboardMetric = {
  label: string;
  value: DashboardValue;
  unit?: string | null;
  note?: string | null;
};

export type TimeDetails = {
  scheduled: string | null;
  estimated: string | null;
  actual: string | null;
  source: string | null;
};

export type PilotDashboard = {
  fetchedAt: string;
  release: {
    releaseNumber: string | null;
    generatedAt: string | null;
    planFormat: string | null;
    dispatcher: string | null;
    captain: string | null;
    ofpId: string | null;
    pdfUrl: string | null;
  };
  times: {
    out: TimeDetails;
    off: TimeDetails;
    on: TimeDetails;
    in: TimeDetails;
  };
  planSummary: {
    flightNumber: string | null;
    callsign: string | null;
    aircraft: string | null;
    registration: string | null;
    origin: string | null;
    destination: string | null;
    alternate: string | null;
    route: string | null;
    cruiseAltitude: string | null;
    distance: string | null;
    estimatedEnroute: string | null;
    costIndex: string | null;
  };
  fuel: {
    unit: string | null;
    metrics: DashboardMetric[];
  };
};

type JsonObject = Record<string, unknown>;

const SIMBRIEF_ENDPOINT = "https://www.simbrief.com/api/xml.fetcher.php";

export function buildSimbriefUrl(identifier: string, lookup: "username" | "userid") {
  const url = new URL(SIMBRIEF_ENDPOINT);
  url.searchParams.set(lookup, identifier);
  url.searchParams.set("json", "v2");
  return url;
}

export function inferLookup(identifier: string): "username" | "userid" {
  return /^\d+$/.test(identifier) ? "userid" : "username";
}

export function normalizeSimbriefData(data: unknown): PilotDashboard {
  const root = asObject(data);

  const originIcao = readString(root, ["origin.icao_code", "origin.icao", "origin.icao_code"]);
  const destinationIcao = readString(root, [
    "destination.icao_code",
    "destination.icao",
    "destination.icao_code"
  ]);
  const alternateIcao = readString(root, [
    "alternate.icao_code",
    "alternate.icao",
    "alternate.icao_code",
    "general.altn_icao"
  ]);
  const units = readString(root, ["params.units", "fuel.units", "weights.units"]);

  return {
    fetchedAt: new Date().toISOString(),
    release: {
      releaseNumber: readString(root, [
        "params.release",
        "general.release",
        "api_params.release",
        "params.static_id"
      ]),
      generatedAt: formatTime(
        readFirst(root, [
          "params.time_generated",
          "params.generated",
          "params.created",
          "general.generated",
          "times.generated"
        ])
      ),
      planFormat: readString(root, ["params.planformat", "params.plan_format", "general.planformat"]),
      dispatcher: readString(root, [
        "crew.dispatcher",
        "crew.dx",
        "params.dispatcher",
        "general.dispatcher"
      ]),
      captain: readString(root, ["crew.captain", "crew.pic", "params.captain", "general.pic"]),
      ofpId: readString(root, ["params.ofp_id", "params.static_id", "general.ofp_id"]),
      pdfUrl: readString(root, [
        "files.pdf",
        "files.pdf.link",
        "files.ofp_pdf",
        "params.pdf_link",
        "general.pdf_link"
      ])
    },
    times: {
      out: buildTimeDetails(root, "out", ["sched_out", "est_out", "out"]),
      off: buildTimeDetails(root, "off", ["sched_off", "est_off", "off"]),
      on: buildTimeDetails(root, "on", ["sched_on", "est_on", "on"]),
      in: buildTimeDetails(root, "in", ["sched_in", "est_in", "in"])
    },
    planSummary: {
      flightNumber: readString(root, [
        "general.flight_number",
        "general.flightnum",
        "params.fltnum",
        "atc.flight_number"
      ]),
      callsign: readString(root, ["atc.callsign", "general.callsign", "params.callsign"]),
      aircraft: joinDefined([
        readString(root, ["aircraft.name", "aircraft.type", "aircraft.icao_code", "general.aircraft"])
      ]),
      registration: readString(root, ["aircraft.reg", "aircraft.registration", "params.reg"]),
      origin: formatAirport(root, "origin", originIcao),
      destination: formatAirport(root, "destination", destinationIcao),
      alternate: formatAirport(root, "alternate", alternateIcao),
      route: readString(root, [
        "general.route",
        "atc.route",
        "navlog.route",
        "params.route",
        "general.route_ifps"
      ]),
      cruiseAltitude: formatCruiseAltitude(readString(root, [
        "general.initial_altitude",
        "general.cruise_altitude",
        "params.fl",
        "atc.initial_altitude"
      ])),
      distance: formatDistance(readFirst(root, [
        "general.route_distance",
        "general.air_distance",
        "general.gc_distance",
        "navlog.distance"
      ])),
      estimatedEnroute: formatDuration(readFirst(root, [
        "times.est_time_enroute",
        "times.sched_time_enroute",
        "general.est_time_enroute",
        "general.ete"
      ])),
      costIndex: readString(root, ["general.costindex", "general.cost_index", "params.civalue"])
    },
    fuel: {
      unit: units,
      metrics: buildFuelMetrics(root, units)
    }
  };
}

function buildTimeDetails(root: JsonObject, label: string, keys: [string, string, string]): TimeDetails {
  const [scheduledKey, estimatedKey, actualKey] = keys;
  const scheduled = formatTime(readFirst(root, [`times.${scheduledKey}`, `general.${scheduledKey}`]));
  const estimated = formatTime(readFirst(root, [`times.${estimatedKey}`, `general.${estimatedKey}`]));
  const actual = formatTime(readFirst(root, [`times.${actualKey}`, `general.${actualKey}`]));

  return {
    scheduled,
    estimated,
    actual,
    source: actual ?? estimated ?? scheduled ?? readString(root, [`times.${label}`, `general.${label}`])
  };
}

function buildFuelMetrics(root: JsonObject, unit: string | null): DashboardMetric[] {
  const definitions: Array<[string, string[]]> = [
    ["Taxi", ["fuel.taxi", "fuel.taxifuel", "fuel.taxi_fuel", "params.taxifuel"]],
    ["Trip", ["fuel.trip", "fuel.enroute_burn", "fuel.plan_ramp_burn", "general.trip_fuel"]],
    ["Contingency", ["fuel.cont", "fuel.contingency", "fuel.contfuel", "fuel.cont_fuel"]],
    ["Alternate", ["fuel.altn", "fuel.alternate", "fuel.alternate_burn", "fuel.altn_fuel"]],
    ["Final Reserve", ["fuel.finres", "fuel.finalreserve", "fuel.reserve", "fuel.reserve_fuel"]],
    ["Extra", ["fuel.extra", "fuel.addedfuel", "params.addedfuel"]],
    ["Minimum Takeoff", ["fuel.min_takeoff", "fuel.min_takeoff_fuel", "fuel.takeoff"]],
    ["Landing", ["fuel.landing", "fuel.arrival", "fuel.min_landing", "fuel.minfod"]],
    ["Block", ["fuel.plan_ramp", "fuel.block", "fuel.minfob", "params.minfob"]]
  ];

  return definitions.map(([label, paths]) => ({
    label,
    value: formatFuel(readFirst(root, paths)),
    unit
  }));
}

function formatAirport(root: JsonObject, section: string, fallbackIcao: string | null) {
  const name = readString(root, [`${section}.name`, `${section}.airport_name`]);
  const iata = readString(root, [`${section}.iata_code`, `${section}.iata`]);
  const icao = fallbackIcao;
  return joinDefined([icao, iata, name], " - ");
}

function formatCruiseAltitude(value: string | null) {
  if (!value) {
    return null;
  }

  const normalized = value.trim().toUpperCase();
  if (normalized.startsWith("FL")) {
    return normalized;
  }

  const numeric = Number(normalized);
  if (Number.isFinite(numeric) && numeric >= 1000) {
    return `FL${Math.round(numeric / 100).toString().padStart(3, "0")}`;
  }

  return value;
}

function formatDistance(value: unknown) {
  const normalized = readPrimitive(value);
  if (!normalized) {
    return null;
  }

  return /\b(nm|mi|km)\b/i.test(normalized) ? normalized : `${normalized} NM`;
}

function formatFuel(value: unknown): string | null {
  const normalized = readPrimitive(value);
  if (!normalized) {
    return null;
  }

  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) {
    return normalized;
  }

  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: numeric % 1 === 0 ? 0 : 1
  }).format(numeric);
}

function formatDuration(value: unknown): string | null {
  const normalized = readPrimitive(value);
  if (!normalized) {
    return null;
  }

  if (normalized.includes(":")) {
    const [hours, minutes] = normalized.split(":");
    return `${Number(hours)}h ${minutes.padStart(2, "0")}m`;
  }

  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) {
    return normalized;
  }

  const minutes = numeric > 24 * 60 ? Math.round(numeric / 60) : Math.round(numeric);
  return `${Math.floor(minutes / 60)}h ${(minutes % 60).toString().padStart(2, "0")}m`;
}

function formatTime(value: unknown): string | null {
  const normalized = readPrimitive(value);
  if (!normalized) {
    return null;
  }

  const numeric = Number(normalized);
  if (Number.isFinite(numeric) && normalized.length >= 9) {
    const milliseconds = numeric < 10_000_000_000 ? numeric * 1000 : numeric;
    return formatDate(new Date(milliseconds));
  }

  const date = new Date(normalized);
  if (!Number.isNaN(date.getTime()) && /[-TZ]/i.test(normalized)) {
    return formatDate(date);
  }

  return normalized;
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short"
  }).format(date);
}

function readString(root: JsonObject, paths: string[]) {
  return readPrimitive(readFirst(root, paths));
}

function readFirst(root: JsonObject, paths: string[]) {
  for (const path of paths) {
    const value = getPath(root, path);
    const primitive = readPrimitive(value);
    if (primitive) {
      return value;
    }
  }

  return null;
}

function getPath(root: JsonObject, path: string): unknown {
  return path.split(".").reduce<unknown>((current, segment) => {
    if (!isObject(current)) {
      return undefined;
    }

    return current[segment];
  }, root);
}

function readPrimitive(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  return null;
}

function joinDefined(values: Array<string | null>, separator = " ") {
  const filtered = values.filter(Boolean) as string[];
  return filtered.length > 0 ? filtered.join(separator) : null;
}

function asObject(value: unknown): JsonObject {
  return isObject(value) ? value : {};
}

function isObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
