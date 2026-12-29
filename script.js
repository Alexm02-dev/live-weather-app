const WMO_CODES = {
  0: { text: "Clear sky", emoji: "☀️", theme: "theme-clear" },
  1: { text: "Mainly clear", emoji: "🌤️", theme: "theme-clear" },
  2: { text: "Partly cloudy", emoji: "⛅", theme: "theme-clouds" },
  3: { text: "Overcast", emoji: "☁️", theme: "theme-clouds" },
  45: { text: "Foggy", emoji: "🌫️", theme: "theme-clouds" },
  48: { text: "Rime fog", emoji: "🌫️", theme: "theme-clouds" },
  51: { text: "Light drizzle", emoji: "🌦️", theme: "theme-rain" },
  53: { text: "Moderate drizzle", emoji: "🌦️", theme: "theme-rain" },
  55: { text: "Dense drizzle", emoji: "🌧️", theme: "theme-rain" },
  61: { text: "Light rain", emoji: "🌦️", theme: "theme-rain" },
  63: { text: "Moderate rain", emoji: "🌧️", theme: "theme-rain" },
  65: { text: "Heavy rain", emoji: "🌧️", theme: "theme-rain" },
  71: { text: "Light snow", emoji: "🌨️", theme: "theme-snow" },
  73: { text: "Moderate snow", emoji: "❄️", theme: "theme-snow" },
  75: { text: "Heavy snow", emoji: "❄️", theme: "theme-snow" },
  80: { text: "Rain showers", emoji: "🌦️", theme: "theme-rain" },
  81: { text: "Heavy showers", emoji: "🌧️", theme: "theme-rain" },
  82: { text: "Violent showers", emoji: "⛈️", theme: "theme-storm" },
  95: { text: "Thunderstorm", emoji: "⛈️", theme: "theme-storm" },
  96: { text: "Thunderstorm w/ hail", emoji: "⛈️", theme: "theme-storm" },
  99: { text: "Severe thunderstorm", emoji: "⛈️", theme: "theme-storm" },
};

let unit = localStorage.getItem("weather_unit") || "C";
let lastLocation = null;
let lastData = null;

const searchForm = document.getElementById("searchForm");
const cityInput = document.getElementById("cityInput");
const unitToggle = document.getElementById("unitToggle");
const geoBtn = document.getElementById("geoBtn");
const statusMsg = document.getElementById("statusMsg");
const weatherCard = document.getElementById("weatherCard");
const forecastSection = document.getElementById("forecastSection");
const forecastGrid = document.getElementById("forecastGrid");
const recentSearches = document.getElementById("recentSearches");

unitToggle.textContent = `°${unit}`;

function getWeatherInfo(code) {
  return WMO_CODES[code] || { text: "Variable", emoji: "🌡️", theme: "theme-default" };
}

function formatTemp(celsius) {
  const val = unit === "C" ? celsius : (celsius * 9) / 5 + 32;
  return `${Math.round(val)}°${unit}`;
}

function showStatus(msg, isError = false) {
  statusMsg.textContent = msg;
  statusMsg.classList.toggle("error", isError);
  statusMsg.classList.remove("hidden");
}

function hideStatus() {
  statusMsg.classList.add("hidden");
}

function saveRecent(city) {
  let list = JSON.parse(localStorage.getItem("weather_recent") || "[]");
  list = [city, ...list.filter((c) => c.toLowerCase() !== city.toLowerCase())].slice(0, 5);
  localStorage.setItem("weather_recent", JSON.stringify(list));
  renderRecent();
}

function renderRecent() {
  const list = JSON.parse(localStorage.getItem("weather_recent") || "[]");
  recentSearches.innerHTML = "";
  list.forEach((city) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.textContent = city;
    btn.addEventListener("click", () => searchCity(city));
    recentSearches.appendChild(btn);
  });
}

function renderWeather(location, data) {
  lastLocation = location;
  lastData = data;

  const current = data.current;
  const info = getWeatherInfo(current.weather_code);

  document.body.className = info.theme;
  document.getElementById("locationName").textContent = location.name;
  document.getElementById("locationMeta").textContent = [location.admin1, location.country].filter(Boolean).join(", ");
  document.getElementById("weatherEmoji").textContent = info.emoji;
  document.getElementById("temperature").textContent = formatTemp(current.temperature_2m);
  document.getElementById("conditionText").textContent = info.text;
  document.getElementById("feelsLike").textContent = `Feels like ${formatTemp(current.apparent_temperature)}`;
  document.getElementById("humidity").textContent = `${current.relative_humidity_2m}%`;
  document.getElementById("wind").textContent = `${Math.round(current.wind_speed_10m)} km/h`;
  document.getElementById("pressure").textContent = `${Math.round(current.surface_pressure)} hPa`;
  document.getElementById("uvIndex").textContent = data.daily.uv_index_max[0]?.toFixed(1) ?? "—";

  forecastGrid.innerHTML = "";
  for (let i = 0; i < 5; i++) {
    const dayDate = new Date(data.daily.time[i] + "T00:00:00");
    const dayName = i === 0 ? "Today" : dayDate.toLocaleDateString("en-US", { weekday: "short" });
    const dayInfo = getWeatherInfo(data.daily.weather_code[i]);

    const el = document.createElement("div");
    el.className = "forecast-card";
    el.innerHTML = `
      <div class="forecast-day">${dayName}</div>
      <div class="forecast-emoji" aria-hidden="true">${dayInfo.emoji}</div>
      <div class="forecast-temps">
        <strong>${formatTemp(data.daily.temperature_2m_max[i])}</strong>
        <span class="forecast-low">${formatTemp(data.daily.temperature_2m_min[i])}</span>
      </div>
    `;
    forecastGrid.appendChild(el);
  }

  weatherCard.classList.remove("hidden");
  forecastSection.classList.remove("hidden");
}

async function fetchForecast(lat, lon, locationMeta) {
  showStatus("Loading weather data...");
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,surface_pressure,wind_speed_10m` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,uv_index_max` +
      `&timezone=auto&forecast_days=5`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Weather service unavailable.");
    const data = await res.json();
    hideStatus();
    renderWeather(locationMeta, data);
  } catch (err) {
    showStatus(err.message || "Failed to load weather.", true);
  }
}

async function searchCity(city) {
  const trimmed = city.trim();
  if (!trimmed) return;
  showStatus(`Searching for "${trimmed}"...`);
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=1&language=en&format=json`
    );
    if (!geoRes.ok) throw new Error("Geocoding service unavailable.");
    const geoData = await geoRes.json();
    if (!geoData.results || geoData.results.length === 0) {
      throw new Error(`No city found matching "${trimmed}".`);
    }
    const loc = geoData.results[0];
    saveRecent(loc.name);
    cityInput.value = loc.name;
    await fetchForecast(loc.latitude, loc.longitude, loc);
  } catch (err) {
    showStatus(err.message || "Could not find location.", true);
  }
}

searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  searchCity(cityInput.value);
});

unitToggle.addEventListener("click", () => {
  unit = unit === "C" ? "F" : "C";
  unitToggle.textContent = `°${unit}`;
  localStorage.setItem("weather_unit", unit);
  if (lastLocation && lastData) renderWeather(lastLocation, lastData);
});

geoBtn.addEventListener("click", () => {
  if (!navigator.geolocation) {
    showStatus("Geolocation is not supported by your browser.", true);
    return;
  }
  showStatus("Detecting your location...");
  navigator.geolocation.getCurrentPosition(
    async ({ coords }) => {
      await fetchForecast(coords.latitude, coords.longitude, {
        name: "Your Location",
        admin1: `${coords.latitude.toFixed(2)}°, ${coords.longitude.toFixed(2)}°`,
        country: "",
      });
    },
    () => showStatus("Location access denied. Please search for a city.", true)
  );
});

renderRecent();
searchCity("Chennai");
