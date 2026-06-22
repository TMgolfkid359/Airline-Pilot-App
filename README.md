# Airline Pilot App

An interactive pilot dispatch dashboard for the latest SimBrief OFP. It is built
with Next.js and is ready to deploy on Vercel.

## Dashboard features

- SimBrief lookup by Navigraph Alias or numeric Pilot ID
- Out / Off / On / In timeline cards
- Dispatch release details
- Operational plan summary with route, airports, aircraft, cruise, distance, and ETE
- Fuel details for taxi, trip, contingency, alternate, reserve, extra, takeoff, landing, and block fuel

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), then enter your SimBrief
Navigraph Alias or Pilot ID.

## SimBrief integration

The app uses a server-side API route:

```text
/api/simbrief?identifier=<alias-or-pilot-id>
```

It fetches the latest OFP from SimBrief using:

```text
https://www.simbrief.com/api/xml.fetcher.php?username=<alias>&json=v2
https://www.simbrief.com/api/xml.fetcher.php?userid=<pilot-id>&json=v2
```

No SimBrief secret is required for the latest OFP fetch endpoint.

## Vercel deployment

1. Import this repository into Vercel.
2. Keep the default framework preset as **Next.js**.
3. Optionally add an environment variable:

```text
NEXT_PUBLIC_DEFAULT_SIMBRIEF_ID=<your alias or pilot id>
```

This preloads the dashboard for that pilot when the page opens. You can still
enter a different Alias or Pilot ID in the dashboard UI.
