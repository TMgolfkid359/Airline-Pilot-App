import { NextResponse } from "next/server";

import { buildSimbriefUrl, inferLookup, normalizeSimbriefData } from "@/lib/simbrief";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const identifier =
    searchParams.get("identifier")?.trim() ??
    process.env.SIMBRIEF_DEFAULT_USER?.trim() ??
    process.env.NEXT_PUBLIC_DEFAULT_SIMBRIEF_ID?.trim() ??
    "";
  const requestedLookup = searchParams.get("lookup");
  const lookup =
    requestedLookup === "username" || requestedLookup === "userid"
      ? requestedLookup
      : inferLookup(identifier);

  if (!identifier) {
    return NextResponse.json(
      {
        error:
          "Add a SimBrief Navigraph Alias or Pilot ID to load the latest OFP."
      },
      { status: 400 }
    );
  }

  const simbriefUrl = buildSimbriefUrl(identifier, lookup);

  try {
    const response = await fetch(simbriefUrl, {
      cache: "no-store",
      headers: {
        Accept: "application/json"
      }
    });

    if (!response.ok) {
      return NextResponse.json(
        {
          error:
            response.status === 400
              ? "SimBrief could not find an OFP for that user. Check the Alias/Pilot ID and generate a flight plan."
              : "SimBrief is not available right now. Try refreshing again shortly."
        },
        { status: response.status }
      );
    }

    const payload = await response.json();
    const errorMessage = getSimbriefError(payload);
    if (errorMessage) {
      return NextResponse.json({ error: errorMessage }, { status: 400 });
    }

    return NextResponse.json({
      lookup,
      identifier,
      dashboard: normalizeSimbriefData(payload)
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? `Unable to load SimBrief data: ${error.message}`
            : "Unable to load SimBrief data."
      },
      { status: 502 }
    );
  }
}

function getSimbriefError(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return "SimBrief returned an empty response.";
  }

  const record = payload as Record<string, unknown>;
  const error = record.error ?? record.message ?? record.fetch;

  if (typeof error === "string" && error.trim()) {
    return error;
  }

  if (error && typeof error === "object") {
    const nested = error as Record<string, unknown>;
    const status = nested.status;
    const message = nested.message ?? nested.error;

    if (status === "Error" && typeof message === "string") {
      return message;
    }
  }

  return null;
}
