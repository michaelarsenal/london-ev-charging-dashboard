# London EV Charging — Free Parking Finder

Interactive **Cloudflare Workers** dashboard to find London EV charge points with **no parking fees while charging** (using **OpenStreetMap Overpass**, **Postcodes.io**, and optional **Open Charge Map** enrichment).

## Features
- **Search by London Postcode or Area:** `SW1A 1AA`, `E14`, `Camden`, `Soho`, `Kensington`, etc.
- **Parking-Fee Classifier:** Groups chargers into **No Parking Fee**, **Conditional / Max Stay**, **Paid Parking**, and **Verify Signage**.
- **Speed & Connector Filters:** Filter by `7 kW+`, `22 kW+`, `50 kW+`, `CCS`, or `Type 2`.
- **One-Tap Navigation:** Direct **Google Maps** & **Waze** links on every charger card.

## Optional Open Charge Map Enrichment
Works out of the box with zero API keys via OpenStreetMap Overpass + Postcodes.io. To also merge Open Charge Map tariff & access comments:
```bash
npx wrangler secret put OCM_API_KEY
```
