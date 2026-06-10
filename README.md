# Weather SG

A lightweight mobile-friendly Singapore weather glance page.

The page answers two quick questions:

- Will it rain in the next 2 hours?
- Will it rain within the next 24 hours?

It uses live data from data.gov.sg and renders forecast areas on a Singapore vector map. Users can tap an area on the map, or use browser location permission to auto-select the closest forecast area.

## Features

- Live 2-hour forecast by area.
- Live 24-hour forecast by broad NEA region.
- Singapore vector map with rain/no-rain markers.
- Optional browser geolocation to select the closest area.
- Plain static HTML, CSS, and JavaScript. No build step.

## Local Development

Run a static server from this folder:

```bash
python3 -m http.server 8123
```

Then open:

```text
http://localhost:8123
```

## Data Sources

- `https://api-open.data.gov.sg/v2/real-time/api/two-hr-forecast`
- `https://api-open.data.gov.sg/v2/real-time/api/twenty-four-hr-forecast`

The included JSON files are OpenAPI reference specs for the data.gov.sg weather APIs.

## Location Permission

Browser geolocation is optional. It works on secure browser contexts such as `localhost` and `https`, and requires the user to grant permission.
