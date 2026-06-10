const API_BASE = "https://api-open.data.gov.sg/v2/real-time/api";
const SG_BOUNDS = {
  minLat: 1.205,
  maxLat: 1.48,
  minLon: 103.57,
  maxLon: 104.1,
  mapWidth: 1068,
  mapHeight: 640,
  padX: 34,
  padY: 46,
};

const elements = {
  refreshButton: document.querySelector("#refreshButton"),
  locationButton: document.querySelector("#locationButton"),
  statusStrip: document.querySelector("#statusStrip"),
  twoHourCard: document.querySelector("#twoHourCard"),
  dayCard: document.querySelector("#dayCard"),
  twoHourVerdict: document.querySelector("#twoHourVerdict"),
  twoHourMeta: document.querySelector("#twoHourMeta"),
  dayVerdict: document.querySelector("#dayVerdict"),
  dayMeta: document.querySelector("#dayMeta"),
  mapPoints: document.querySelector("#mapPoints"),
  selectedArea: document.querySelector("#selectedArea"),
  temperatureValue: document.querySelector("#temperatureValue"),
  humidityValue: document.querySelector("#humidityValue"),
  windValue: document.querySelector("#windValue"),
};

let areaForecasts = [];
let selectedAreaName = "";
let dayRecord = null;
let triedAutoLocation = false;

const REGION_CENTERS = {
  west: { latitude: 1.35, longitude: 103.7 },
  north: { latitude: 1.42, longitude: 103.82 },
  central: { latitude: 1.34, longitude: 103.83 },
  east: { latitude: 1.35, longitude: 103.96 },
  south: { latitude: 1.27, longitude: 103.84 },
};

const isRain = (forecast = "") => /rain|shower|thunder/i.test(forecast);

const escapeHtml = (value = "") => value
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");

const formatTime = (value) => {
  if (!value) return "--";
  return new Intl.DateTimeFormat("en-SG", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Singapore",
  }).format(new Date(value));
};

const formatRange = (value, suffix = "") => {
  if (!value || value.low == null || value.high == null) return "--";
  return `${value.low}-${value.high}${suffix}`;
};

const distanceKm = (a, b) => {
  const toRad = (value) => value * Math.PI / 180;
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

const nearestRegion = (location) => Object.entries(REGION_CENTERS)
  .map(([name, center]) => ({ name, distance: distanceKm(location, center) }))
  .sort((a, b) => a.distance - b.distance)[0]?.name || "central";

function regionalForecastsFor(location) {
  if (!dayRecord || !location) return [];
  const region = nearestRegion(location);
  return (dayRecord.periods || [])
    .map((period) => ({
      region,
      time: period.timePeriod?.text || "24 hours",
      forecast: period.regions?.[region]?.text || "Unavailable",
    }))
    .filter((period) => period.forecast !== "Unavailable");
}

const rainPeriodText = (periods) => {
  const rainPeriods = periods.filter((period) => isRain(period.forecast));
  if (!rainPeriods.length) return "No rain in listed 24h periods.";
  return rainPeriods
    .map((period) => `${period.time}: ${period.forecast}`)
    .join(" / ");
};

const project = ({ latitude, longitude }) => {
  const x = ((longitude - SG_BOUNDS.minLon) / (SG_BOUNDS.maxLon - SG_BOUNDS.minLon))
    * (SG_BOUNDS.mapWidth - SG_BOUNDS.padX * 2) + SG_BOUNDS.padX;
  const y = ((SG_BOUNDS.maxLat - latitude) / (SG_BOUNDS.maxLat - SG_BOUNDS.minLat))
    * (SG_BOUNDS.mapHeight - SG_BOUNDS.padY * 2) + SG_BOUNDS.padY;
  return {
    x: Math.max(18, Math.min(SG_BOUNDS.mapWidth - 18, x)),
    y: Math.max(18, Math.min(SG_BOUNDS.mapHeight - 18, y)),
  };
};

async function fetchJson(path) {
  const response = await fetch(`${API_BASE}${path}`);
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  const json = await response.json();
  if (json.code !== 0) throw new Error(json.errorMsg || "Weather API returned an error");
  return json.data;
}

function renderDayForecast(data) {
  dayRecord = data.records?.[0] || null;
  const general = dayRecord?.general;
  const forecast = general?.forecast?.text || "Unavailable";
  const raining = isRain(forecast);

  elements.dayCard.classList.toggle("rain", raining);
  elements.dayVerdict.textContent = raining ? "Rain" : "No Rain";
  elements.dayMeta.textContent = `${forecast}. Updated ${formatTime(dayRecord?.updatedTimestamp)}.`;
  elements.temperatureValue.textContent = formatRange(general?.temperature, "°C");
  elements.humidityValue.textContent = formatRange(general?.relativeHumidity, "%");
  elements.windValue.textContent = general?.wind
    ? `${general.wind.direction || ""} ${formatRange(general.wind.speed, " km/h")}`.trim()
    : "--";
}

function renderTwoHourSummary(data) {
  const item = data.items?.[0];
  const forecasts = item?.forecasts || [];
  const locations = new Map(
    (data.area_metadata || []).map((area) => [area.name, area.label_location])
  );

  areaForecasts = forecasts
    .map((forecast) => ({
      ...forecast,
      rainy: isRain(forecast.forecast),
      location: locations.get(forecast.area),
    }))
    .filter((forecast) => forecast.location)
    .sort((a, b) => a.area.localeCompare(b.area));

  const rainyAreas = areaForecasts.filter((forecast) => forecast.rainy);
  const hasRain = rainyAreas.length > 0;
  elements.twoHourCard.classList.toggle("rain", hasRain);
  elements.twoHourVerdict.textContent = hasRain ? "Rain" : "No Rain";
  elements.twoHourMeta.textContent = item?.valid_period?.text
    ? `Singapore-wide. Valid ${item.valid_period.text}.`
    : `Singapore-wide. Updated ${formatTime(item?.timestamp)}.`;

  selectedAreaName = rainyAreas[0]?.area || areaForecasts[0]?.area || "";
  renderMap();
  renderSelectedArea(selectedAreaName);
}

function renderMap() {
  elements.mapPoints.innerHTML = areaForecasts.map((forecast) => {
    const point = project(forecast.location);
    const area = escapeHtml(forecast.area);
    const weather = escapeHtml(forecast.forecast);
    const classes = [
      "map-point",
      forecast.rainy ? "rain" : "",
      forecast.area === selectedAreaName ? "selected" : "",
    ].filter(Boolean).join(" ");

    return `
      <g class="${classes}" tabindex="0" role="button" data-area="${area}" aria-label="${area}: ${weather}">
        <title>${area}: ${weather}</title>
        <circle class="map-hit" cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="20"></circle>
        <circle class="map-dot" cx="${point.x.toFixed(2)}" cy="${point.y.toFixed(2)}" r="7"></circle>
      </g>
    `;
  }).join("");
}

function renderSelectedArea(areaName) {
  selectedAreaName = areaName;
  const forecast = areaForecasts.find((item) => item.area === areaName);
  renderSelectedSummaries(forecast);
  const regionalForecasts = regionalForecastsFor(forecast?.location);
  const region = regionalForecasts[0]?.region;
  const hasRegionalRain = regionalForecasts.some((period) => isRain(period.forecast));
  const regionalText = regionalForecasts.length ? rainPeriodText(regionalForecasts) : "--";

  elements.selectedArea.innerHTML = forecast
    ? `
        <span>Selected area</span>
        <strong>${escapeHtml(forecast.area)}</strong>
        <div class="selected-forecast-grid">
          <div>
            <span>Next 2 hours</span>
            <strong class="${forecast.rainy ? "rain" : ""}">${forecast.rainy ? "Rain" : "No Rain"}</strong>
            <p>${escapeHtml(forecast.forecast)}</p>
          </div>
          <div>
            <span>24 hours${region ? ` (${region})` : ""}</span>
            <strong class="${hasRegionalRain ? "rain" : ""}">${hasRegionalRain ? "Rain" : "No Rain"}</strong>
            <p>${escapeHtml(regionalText)}</p>
          </div>
        </div>
      `
    : `
        <span>Selected area</span>
        <strong>--</strong>
        <p>--</p>
      `;
}

function selectMapPoint(areaName) {
  if (!areaName) return;
  renderSelectedArea(areaName);
  renderMap();
}

function renderSelectedSummaries(forecast) {
  if (!forecast) return;

  const regionalForecasts = regionalForecastsFor(forecast.location);
  const hasRegionalRain = regionalForecasts.some((period) => isRain(period.forecast));
  const region = regionalForecasts[0]?.region;
  const regionLabel = region ? region[0].toUpperCase() + region.slice(1) : "regional";

  elements.twoHourCard.classList.toggle("rain", forecast.rainy);
  elements.twoHourVerdict.textContent = forecast.rainy ? "Rain" : "No Rain";
  elements.twoHourMeta.innerHTML = `${escapeHtml(forecast.area)}. <small>${escapeHtml(forecast.forecast)}</small>`;

  if (regionalForecasts.length) {
    elements.dayCard.classList.toggle("rain", hasRegionalRain);
    elements.dayVerdict.textContent = hasRegionalRain ? "Rain" : "No Rain";
    elements.dayMeta.innerHTML = `${escapeHtml(regionLabel)} region. <small>${escapeHtml(rainPeriodText(regionalForecasts))}</small>`;
  }
}

function selectClosestArea(location) {
  const closest = areaForecasts
    .map((forecast) => ({ forecast, distance: distanceKm(location, forecast.location) }))
    .sort((a, b) => a.distance - b.distance)[0];

  if (!closest) return;
  selectMapPoint(closest.forecast.area);
  elements.statusStrip.textContent = `Selected ${closest.forecast.area} from browser location.`;
}

function requestLocation() {
  if (!navigator.geolocation) {
    elements.statusStrip.textContent = "Browser location is not available.";
    return;
  }

  elements.locationButton.disabled = true;
  elements.statusStrip.textContent = "Requesting location...";
  navigator.geolocation.getCurrentPosition(
    (position) => {
      elements.locationButton.disabled = false;
      selectClosestArea({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
    },
    (error) => {
      elements.locationButton.disabled = false;
      elements.statusStrip.textContent = error.message || "Location permission was not granted.";
    },
    { enableHighAccuracy: false, maximumAge: 300000, timeout: 10000 }
  );
}

async function autoSelectLocationIfAllowed() {
  if (triedAutoLocation || !navigator.permissions || !navigator.geolocation) return;
  triedAutoLocation = true;

  try {
    const permission = await navigator.permissions.query({ name: "geolocation" });
    if (permission.state === "granted") requestLocation();
  } catch {
    // Some browsers do not expose geolocation through the Permissions API.
  }
}

async function loadForecasts() {
  elements.refreshButton.disabled = true;
  elements.statusStrip.textContent = "Loading forecast...";

  try {
    const [today, twoHour] = await Promise.all([
      fetchJson("/twenty-four-hr-forecast"),
      fetchJson("/two-hr-forecast"),
    ]);

    renderDayForecast(today);
    renderTwoHourSummary(twoHour);
    elements.statusStrip.textContent = "Live data from data.gov.sg.";
    autoSelectLocationIfAllowed();
  } catch (error) {
    elements.statusStrip.textContent = `Could not load forecast: ${error.message}`;
    elements.twoHourVerdict.textContent = "Unavailable";
    elements.dayVerdict.textContent = "Unavailable";
    elements.mapPoints.innerHTML = "";
    renderSelectedArea("");
  } finally {
    elements.refreshButton.disabled = false;
  }
}

elements.refreshButton.addEventListener("click", loadForecasts);
elements.locationButton.addEventListener("click", requestLocation);
elements.mapPoints.addEventListener("click", (event) => {
  selectMapPoint(event.target.closest(".map-point")?.dataset.area);
});
elements.mapPoints.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  selectMapPoint(event.target.closest(".map-point")?.dataset.area);
});

loadForecasts();
