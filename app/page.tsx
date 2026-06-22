"use client";

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode
} from "react";

import type { DashboardMetric, PilotDashboard, TimeDetails } from "@/lib/simbrief";

type SimbriefResponse = {
  lookup: "username" | "userid";
  identifier: string;
  dashboard: PilotDashboard;
};

const defaultIdentifier = process.env.NEXT_PUBLIC_DEFAULT_SIMBRIEF_ID ?? "";

export default function Home() {
  const [identifier, setIdentifier] = useState(defaultIdentifier);
  const [lookup, setLookup] = useState<"auto" | "username" | "userid">("auto");
  const [dashboard, setDashboard] = useState<PilotDashboard | null>(null);
  const [activeLookup, setActiveLookup] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const savedIdentifier = window.localStorage.getItem("simbrief-identifier");
    const savedLookup = window.localStorage.getItem("simbrief-lookup");
    const restoredLookup =
      savedLookup === "auto" || savedLookup === "username" || savedLookup === "userid"
        ? savedLookup
        : "auto";

    queueMicrotask(() => {
      if (savedIdentifier) {
        setIdentifier(savedIdentifier);
        setLookup(restoredLookup);
        void loadDashboard(savedIdentifier, restoredLookup);
        return;
      }

      if (defaultIdentifier) {
        void loadDashboard(defaultIdentifier, "auto");
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasConfiguredPilot = identifier.trim().length > 0;

  async function loadDashboard(
    nextIdentifier = identifier,
    nextLookup = lookup
  ) {
    const trimmedIdentifier = nextIdentifier.trim();

    if (!trimmedIdentifier) {
      setError("Enter your SimBrief Navigraph Alias or Pilot ID to load an OFP.");
      return;
    }

    setIsLoading(true);
    setError(null);

    const params = new URLSearchParams({ identifier: trimmedIdentifier });
    if (nextLookup !== "auto") {
      params.set("lookup", nextLookup);
    }

    try {
      const response = await fetch(`/api/simbrief?${params.toString()}`, {
        cache: "no-store"
      });
      const payload: unknown = await response.json();

      if (!response.ok) {
        throw new Error(getResponseError(payload) ?? "Unable to load SimBrief data.");
      }

      if (!isSimbriefResponse(payload)) {
        throw new Error(getResponseError(payload) ?? "Unexpected SimBrief response.");
      }

      window.localStorage.setItem("simbrief-identifier", trimmedIdentifier);
      window.localStorage.setItem("simbrief-lookup", nextLookup);
      setDashboard(payload.dashboard);
      setActiveLookup(`${payload.lookup}: ${payload.identifier}`);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Unable to load SimBrief data."
      );
      setDashboard(null);
      setActiveLookup(null);
    } finally {
      setIsLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadDashboard();
  }

  return (
    <main className="dashboard-shell">
      <section className="hero">
        <div>
          <p className="eyebrow">SimBrief OFP</p>
          <h1>Pilot Dispatch Dashboard</h1>
          <p className="hero-copy">
            Pull your latest SimBrief flight plan and keep the operational
            essentials in one quick cockpit-ready view.
          </p>
        </div>

        <form className="lookup-card" onSubmit={handleSubmit}>
          <label htmlFor="simbrief-id">Navigraph Alias or Pilot ID</label>
          <div className="lookup-row">
            <input
              id="simbrief-id"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder="e.g. pilot alias or 123456"
              autoComplete="username"
            />
            <select
              aria-label="SimBrief lookup type"
              value={lookup}
              onChange={(event) =>
                setLookup(event.target.value as "auto" | "username" | "userid")
              }
            >
              <option value="auto">Auto</option>
              <option value="username">Alias</option>
              <option value="userid">Pilot ID</option>
            </select>
          </div>
          <button type="submit" disabled={isLoading}>
            {isLoading ? "Loading OFP..." : "Load latest OFP"}
          </button>
          {activeLookup ? (
            <p className="muted">Showing latest flight for {activeLookup}</p>
          ) : (
            <p className="muted">
              The app fetches JSON v2 from SimBrief through a server route.
            </p>
          )}
        </form>
      </section>

      {error ? <div className="status error">{error}</div> : null}

      {!dashboard && !error ? (
        <EmptyState hasConfiguredPilot={hasConfiguredPilot} />
      ) : null}

      {dashboard ? (
        <DashboardContent
          dashboard={dashboard}
          isLoading={isLoading}
          onRefresh={() => void loadDashboard()}
        />
      ) : null}
    </main>
  );
}

function DashboardContent({
  dashboard,
  isLoading,
  onRefresh
}: {
  dashboard: PilotDashboard;
  isLoading: boolean;
  onRefresh: () => void;
}) {
  const summaryItems = useMemo<Array<[string, string | null]>>(
    () => [
      ["Flight", dashboard.planSummary.flightNumber],
      ["Callsign", dashboard.planSummary.callsign],
      ["Aircraft", dashboard.planSummary.aircraft],
      ["Registration", dashboard.planSummary.registration],
      ["From", dashboard.planSummary.origin],
      ["To", dashboard.planSummary.destination],
      ["Alternate", dashboard.planSummary.alternate],
      ["Cruise", dashboard.planSummary.cruiseAltitude],
      ["Distance", dashboard.planSummary.distance],
      ["ETE", dashboard.planSummary.estimatedEnroute],
      ["Cost Index", dashboard.planSummary.costIndex]
    ],
    [dashboard.planSummary]
  );

  return (
    <div className="dashboard-grid">
      <section className="panel panel-wide">
        <PanelHeader
          eyebrow="Departure and arrival timeline"
          title="Out / Off / On / In"
          action={
            <button className="secondary-button" disabled={isLoading} onClick={onRefresh}>
              {isLoading ? "Refreshing..." : "Refresh OFP"}
            </button>
          }
        />
        <div className="time-grid">
          <TimeCard label="Out" details={dashboard.times.out} />
          <TimeCard label="Off" details={dashboard.times.off} />
          <TimeCard label="On" details={dashboard.times.on} />
          <TimeCard label="In" details={dashboard.times.in} />
        </div>
      </section>

      <section className="panel">
        <PanelHeader eyebrow="Dispatch" title="Release" />
        <dl className="detail-list">
          <Detail label="Release" value={dashboard.release.releaseNumber} />
          <Detail label="Generated" value={dashboard.release.generatedAt} />
          <Detail label="Format" value={dashboard.release.planFormat} />
          <Detail label="Dispatcher" value={dashboard.release.dispatcher} />
          <Detail label="Captain" value={dashboard.release.captain} />
          <Detail label="OFP ID" value={dashboard.release.ofpId} />
        </dl>
        {dashboard.release.pdfUrl ? (
          <a
            className="pdf-link"
            href={dashboard.release.pdfUrl}
            rel="noreferrer"
            target="_blank"
          >
            Open dispatch PDF
          </a>
        ) : null}
      </section>

      <section className="panel panel-wide">
        <PanelHeader eyebrow="Operational flight plan" title="Plan Summary" />
        <dl className="summary-grid">
          {summaryItems.map(([label, value]) => (
            <Detail key={label} label={label} value={value} />
          ))}
        </dl>
        <div className="route-box">
          <span>Route</span>
          <p>{dashboard.planSummary.route ?? "Route not available in latest OFP."}</p>
        </div>
      </section>

      <section className="panel">
        <PanelHeader eyebrow="Fuel" title="Fuel Details" />
        <div className="fuel-list">
          {dashboard.fuel.metrics.map((metric) => (
            <FuelRow key={metric.label} metric={metric} fallbackUnit={dashboard.fuel.unit} />
          ))}
        </div>
      </section>
    </div>
  );
}

function PanelHeader({
  eyebrow,
  title,
  action
}: {
  eyebrow: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="panel-header">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
      </div>
      {action}
    </div>
  );
}

function TimeCard({ label, details }: { label: string; details: TimeDetails }) {
  return (
    <article className="time-card">
      <span>{label}</span>
      <strong>{details.source ?? "--"}</strong>
      <dl>
        <Detail label="Sched" value={details.scheduled} />
        <Detail label="Est" value={details.estimated} />
        <Detail label="Actual" value={details.actual} />
      </dl>
    </article>
  );
}

function Detail({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value ?? "--"}</dd>
    </div>
  );
}

function FuelRow({
  metric,
  fallbackUnit
}: {
  metric: DashboardMetric;
  fallbackUnit: string | null;
}) {
  return (
    <div className="fuel-row">
      <span>{metric.label}</span>
      <strong>
        {metric.value ?? "--"}
        {metric.value && (metric.unit ?? fallbackUnit) ? (
          <small>{metric.unit ?? fallbackUnit}</small>
        ) : null}
      </strong>
    </div>
  );
}

function isSimbriefResponse(payload: unknown): payload is SimbriefResponse {
  return (
    Boolean(payload) &&
    typeof payload === "object" &&
    "lookup" in payload &&
    "identifier" in payload &&
    "dashboard" in payload
  );
}

function getResponseError(payload: unknown) {
  if (!payload || typeof payload !== "object" || !("error" in payload)) {
    return null;
  }

  const error = (payload as { error?: unknown }).error;
  return typeof error === "string" ? error : null;
}

function EmptyState({ hasConfiguredPilot }: { hasConfiguredPilot: boolean }) {
  return (
    <section className="empty-state">
      <p className="eyebrow">Ready for dispatch</p>
      <h2>{hasConfiguredPilot ? "Load your latest flight" : "Connect a SimBrief pilot"}</h2>
      <p>
        Enter a Navigraph Alias or numeric SimBrief Pilot ID above. Once loaded,
        this page will show release data, plan summary, OOOI times, and fuel
        details for the latest generated OFP.
      </p>
    </section>
  );
}
