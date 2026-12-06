
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getDatabase,
  ref,
  onValue
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";
import {
  getAuth,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// ============================================================================
// 1. FIREBASE CONFIGURATION - NEW SMARTPARKING-DATABASE PROJECT
// ============================================================================

const firebaseConfig = {
  apiKey: "AIzaSyDLYyfj_TxiyBaRtIMgbLMeKRbTMpKyzvI",
  authDomain: "smartparking-database.firebaseapp.com",
  databaseURL: "https://smartparking-database-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "smartparking-database",
  storageBucket: "smartparking-database.firebasestorage.app",
  messagingSenderId: "378640726439",
  appId: "1:378640726439:web:d28b8c943e89a106279e82",
  measurementId: "G-PEZJGNNDSP"
};

const firebaseApp = initializeApp(firebaseConfig);
const database = getDatabase(firebaseApp);
const auth = getAuth(firebaseApp);

const FIREBASE_DATABASE_URL =
  "https://smartparking-database-default-rtdb.asia-southeast1.firebasedatabase.app";

// ============================================================================
// 2. GOOGLE MAPS DEMO KEY QUOTA LISTENER
// ============================================================================

window.gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
};

const originalConsoleError = console.error;

console.error = (...args) => {
  originalConsoleError.apply(console, args);

  const message = args.map((item) => String(item)).join(" ");

  if (
    message.includes("OverQuotaMapError") ||
    message.includes("QuotaExceededError")
  ) {
    window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
  }
};

window.addEventListener("gmp-quota-exceeded", () => {
  const banner = document.getElementById("gmp-quota-banner");

  if (banner) {
    banner.classList.remove("hidden");
  }
});

// ============================================================================
// 3. DEFAULT PARKING DATA
// ============================================================================

const DEFAULT_FIREBASE_STATE = {
  parking: {
    slots: {
      slot1: { occupied: false },
      slot2: { occupied: true },
      slot3: { occupied: false },
      slot4: { occupied: true }
    }
  }
};

const PARKING_CENTER = {
  lat: 12.9716,
  lng: 77.5946
};

const SLOT_METADATA = {
  slot1: {
    key: "slot1",
    number: "01",
    title: "Parking Slot 01",
    zone: "Bay A1 · North Entry",
    sensorId: "ESP32-HC01",
    lat: 12.97168,
    lng: 77.59448
  },

  slot2: {
    key: "slot2",
    number: "02",
    title: "Parking Slot 02",
    zone: "Bay A2 · North Entry",
    sensorId: "ESP32-HC02",
    lat: 12.97168,
    lng: 77.59456
  },

  slot3: {
    key: "slot3",
    number: "03",
    title: "Parking Slot 03",
    zone: "Bay A3 · EV Ready",
    sensorId: "ESP32-HC03",
    lat: 12.97168,
    lng: 77.59464
  },

  slot4: {
    key: "slot4",
    number: "04",
    title: "Parking Slot 04",
    zone: "Bay A4 · Express Exit",
    sensorId: "ESP32-HC04",
    lat: 12.97168,
    lng: 77.59472
  }
};

let firebaseState = structuredClone(DEFAULT_FIREBASE_STATE);

let currentFilter = "all";
let simulationInterval = null;
let firebaseConnected = false;

// ============================================================================
// 4. AI PARKING PREDICTION DEMO DATASET
// ============================================================================

const PREDICTION_PROFILES = {
  weekday: {
    label: "Weekday Profile",
    peakHours: "08:30 – 11:00",
    hourlyCurve: [15, 35, 78, 86, 64, 52, 48, 72, 82, 55, 28, 12],

    windows: {
      morning: {
        label: "08:00 – 11:00",
        availableSpaces: 1,
        demand: "High",
        availabilityPct: 25,
        insight:
          "Morning commuter arrival creates peak bay saturation. Arriving before 08:30 improves bay selection."
      },

      midday: {
        label: "11:00 – 14:00",
        availableSpaces: 2,
        demand: "Moderate",
        availabilityPct: 50,
        insight:
          "Steady midday turnover frees up spaces near the north entry between 12:00 and 13:30."
      },

      afternoon: {
        label: "14:00 – 17:00",
        availableSpaces: 3,
        demand: "Low-Moderate",
        availabilityPct: 75,
        insight:
          "Afternoon departures keep three out of four slots open on average prior to the evening rush."
      },

      evening: {
        label: "17:00 – 20:00",
        availableSpaces: 4,
        demand: "Low",
        availabilityPct: 100,
        insight:
          "Post-peak evening transition clears all monitored bays with minimal entrance wait times."
      }
    }
  },

  weekend: {
    label: "Weekend Profile",
    peakHours: "12:00 – 15:00",
    hourlyCurve: [8, 14, 22, 34, 46, 52, 45, 38, 28, 20, 12, 6],

    windows: {
      morning: {
        label: "08:00 – 11:00",
        availableSpaces: 4,
        demand: "Very Low",
        availabilityPct: 100,
        insight:
          "Quiet weekend morning schedule. All four spaces are forecasted open for immediate entry."
      },

      midday: {
        label: "11:00 – 14:00",
        availableSpaces: 3,
        demand: "Low-Moderate",
        availabilityPct: 75,
        insight:
          "Light midday visitor traffic leaves at least three bays available throughout the lunch hours."
      },

      afternoon: {
        label: "14:00 – 17:00",
        availableSpaces: 3,
        demand: "Low",
        availabilityPct: 75,
        insight:
          "Consistent open capacity across Slots 01–04 with zero gate queuing expected."
      },

      evening: {
        label: "17:00 – 20:00",
        availableSpaces: 4,
        demand: "Very Low",
        availabilityPct: 100,
        insight:
          "Evening demand tapers off completely, leaving all four spaces open."
      }
    }
  }
};

let selectedDay = "weekday";
let selectedWindow = "morning";

// ============================================================================
// 5. GOOGLE MAPS REFERENCES
// ============================================================================

let googleMap = null;
let sharedInfoWindow = null;

const mapMarkers = new Map();

let userLocationMarker = null;

// ============================================================================
// 6. HELPER FUNCTIONS
// ============================================================================

function getSlotList() {
  return Object.keys(SLOT_METADATA).map((key) => {
    const meta = SLOT_METADATA[key];

    const slotData =
      firebaseState.parking.slots[key] || { occupied: false };

    const occupied = Boolean(slotData.occupied);

    return {
      ...meta,
      occupied,

      // Demo distance only. ESP32 currently sends status strings.
      distanceCm: occupied
        ? 28 + Number(meta.number) * 3
        : 182 + Number(meta.number) * 4
    };
  });
}

function formatCurrentTime() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

function getSlotSvg(occupied) {
  if (!occupied) {
    return `
      <svg width="44" height="34" viewBox="0 0 24 24"
        fill="none" stroke="currentColor"
        stroke-width="1.8" stroke-linecap="round"
        stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9"></circle>
        <polyline points="8.5 12.5 11 15 15.5 9.5"></polyline>
      </svg>
    `;
  }

  return `
    <svg width="48" height="34" viewBox="0 0 24 24"
      fill="none" stroke="currentColor"
      stroke-width="1.8" stroke-linecap="round"
      stroke-linejoin="round" aria-hidden="true">
      <path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11"></path>
      <rect x="3" y="11" width="18" height="6" rx="2"></rect>
      <circle cx="7" cy="17" r="1.5"></circle>
      <circle cx="17" cy="17" r="1.5"></circle>
    </svg>
  `;
}

// ============================================================================
// 7. DASHBOARD METRICS
// ============================================================================

function updateDashboardMetrics(slots) {
  const total = slots.length;

  const occupiedCount = slots.filter(
    (slot) => slot.occupied
  ).length;

  const availableCount = total - occupiedCount;

  const availabilityPct = total
    ? Math.round((availableCount / total) * 100)
    : 0;

  const kpiTotal = document.getElementById("kpi-total");
  const kpiAvailable = document.getElementById("kpi-available");
  const kpiOccupied = document.getElementById("kpi-occupied");
  const kpiPct = document.getElementById("kpi-percentage");
  const kpiBar = document.getElementById("kpi-progress-bar");
  const heroAvail = document.getElementById("hero-live-avail");
  const updatedTime = document.getElementById("last-updated-time");

  if (kpiTotal) kpiTotal.textContent = String(total);

  if (kpiAvailable) {
    kpiAvailable.textContent = String(availableCount);
  }

  if (kpiOccupied) {
    kpiOccupied.textContent = String(occupiedCount);
  }

  if (kpiPct) {
    kpiPct.textContent = `${availabilityPct}%`;
  }

  if (kpiBar) {
    kpiBar.style.width = `${availabilityPct}%`;
  }

  if (heroAvail) {
    heroAvail.textContent = `${availableCount} / ${total} Open`;
  }

  if (updatedTime) {
    updatedTime.textContent = formatCurrentTime();
  }
}

// ============================================================================
// 8. PARKING SLOT CARDS
// ============================================================================

function renderSlotCards(slots) {
  const grid = document.getElementById("slots-grid");

  if (!grid) return;

  const filtered = slots.filter((slot) => {
    if (currentFilter === "available") {
      return !slot.occupied;
    }

    if (currentFilter === "occupied") {
      return slot.occupied;
    }

    return true;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="glass-panel slots-empty">
        <p>
          <strong>No parking spaces match this filter.</strong>
          Switch to "All Spaces" to view all slots.
        </p>
      </div>
    `;

    return;
  }

  grid.innerHTML = filtered
    .map((slot) => {
      const stateClass = slot.occupied
        ? "is-occupied"
        : "is-available";

      const statusLabel = slot.occupied
        ? "OCCUPIED"
        : "AVAILABLE";

      return `
        <article class="glass-panel slot-card"
          data-slot-key="${slot.key}">

          <div class="slot-header">
            <div>
              <h3 class="slot-title">${slot.title}</h3>
              <p class="slot-sub">${slot.zone}</p>
            </div>

            <span class="slot-node">${slot.sensorId}</span>
          </div>

          <div class="slot-bay-box ${stateClass}">
            ${getSlotSvg(slot.occupied)}

            <span class="bay-metric tabular-nums">
              Ultrasonic: ${slot.distanceCm} cm
            </span>
          </div>

          <div class="slot-status-banner ${stateClass}" role="status">
            <span>${statusLabel}</span>
          </div>

          <button type="button"
            class="slot-toggle-btn"
            data-toggle-key="${slot.key}"
            ${firebaseConnected ? "disabled" : ""}>
            ${firebaseConnected ? "Controlled by ESP32 Sensor" : "Demo Toggle"}
          </button>

        </article>
      `;
    })
    .join("");
}

// ============================================================================
// 9. MAP SLOT BUTTONS
// ============================================================================

function renderMapPinButtons(slots) {
  const container = document.getElementById("map-slot-buttons");

  if (!container) return;

  container.innerHTML = slots
    .map((slot) => {
      const stateClass = slot.occupied
        ? "is-occupied"
        : "is-available";

      const label = slot.occupied
        ? "OCCUPIED"
        : "AVAILABLE";

      return `
        <button type="button"
          class="map-slot-btn"
          data-map-slot="${slot.key}">

          <span>Slot ${slot.number}</span>

          <span class="pin-state ${stateClass}">
            ${label}
          </span>

        </button>
      `;
    })
    .join("");
}

// ============================================================================
// 10. REFRESH ALL DASHBOARD VIEWS
// ============================================================================

function refreshAllViews() {
  const slots = getSlotList();

  updateDashboardMetrics(slots);
  renderSlotCards(slots);
  renderMapPinButtons(slots);
  syncMapMarkers(slots);
}

// ============================================================================
// 11. MANUAL SLOT TOGGLE - DEMO MODE ONLY
// ============================================================================

function toggleSlot(slotKey) {
  if (firebaseConnected) {
    console.warn("Live ESP32 mode is active. Manual changes are disabled.");
    return;
  }

  if (!firebaseState.parking.slots[slotKey]) return;

  firebaseState.parking.slots[slotKey].occupied =
    !firebaseState.parking.slots[slotKey].occupied;

  refreshAllViews();
}

// ============================================================================
// 12. SIMULATION - DEMO MODE ONLY
// ============================================================================

function toggleSimulation() {
  if (firebaseConnected) {
    console.warn("Simulation is disabled while live Firebase data is connected.");
    return;
  }

  const btn = document.getElementById("sim-toggle-btn");

  if (!btn) return;

  if (simulationInterval !== null) {
    clearInterval(simulationInterval);

    simulationInterval = null;

    btn.textContent = "Start Live Simulation";
    btn.classList.remove("btn-primary");
    btn.classList.add("btn-glass");

    return;
  }

  btn.textContent = "Pause Simulation";
  btn.classList.remove("btn-glass");
  btn.classList.add("btn-primary");

  const keys = Object.keys(SLOT_METADATA);

  simulationInterval = setInterval(() => {
    const randomKey = keys[
      Math.floor(Math.random() * keys.length)
    ];

    toggleSlot(randomKey);
  }, 3200);
}

function resetSlots() {
  if (firebaseConnected) {
    console.warn("Reset is disabled while live ESP32 data is connected.");
    return;
  }

  if (simulationInterval !== null) {
    clearInterval(simulationInterval);

    simulationInterval = null;

    const btn = document.getElementById("sim-toggle-btn");

    if (btn) {
      btn.textContent = "Start Live Simulation";
      btn.classList.remove("btn-primary");
      btn.classList.add("btn-glass");
    }
  }

  firebaseState = structuredClone(DEFAULT_FIREBASE_STATE);

  refreshAllViews();
}

// ============================================================================
// 13. FIREBASE REALTIME DATABASE CONNECTION
// ============================================================================
// Arihant's ESP32 writes to:
// /parking
//
// Expected data:
// {
//   "slot1": "AVAILABLE",
//   "slot2": "OCCUPIED",
//   "slot3": "AVAILABLE",
//   "slot4": "AVAILABLE",
//   "availableCount": 3
// }
//
// This listener converts the status strings into booleans for the website.
// ============================================================================

async function connectFirebaseRealtimeDatabase() {
  const sourceLabel = document.getElementById("data-source-label");

  try {
    if (sourceLabel) {
      sourceLabel.textContent = "Connecting to Firebase...";
    }

    await signInAnonymously(auth);

    const parkingRef = ref(database, "parking");

    onValue(
      parkingRef,

      (snapshot) => {
        const data = snapshot.val();

        if (!data) {
          console.warn("No parking data found in Firebase.");

          if (sourceLabel) {
            sourceLabel.textContent = "Waiting for ESP32 Data";
          }

          return;
        }

        const slots = {};

        for (let i = 1; i <= 4; i++) {
          const status = data[`slot${i}`];

          if (status !== undefined && status !== null) {
            const normalizedStatus = String(status)
              .trim()
              .toUpperCase();

            slots[`slot${i}`] = {
              occupied: normalizedStatus === "OCCUPIED"
            };
          }
        }

        firebaseState.parking.slots = {
          ...firebaseState.parking.slots,
          ...slots
        };

        firebaseConnected = true;

        if (sourceLabel) {
          sourceLabel.textContent = "Firebase RTDB Connected";
        }

        const simBtn = document.getElementById("sim-toggle-btn");

        if (simBtn) {
          simBtn.disabled = true;
          simBtn.textContent = "Live ESP32 Data Active";
        }

        const resetBtn = document.getElementById("reset-slots-btn");

        if (resetBtn) {
          resetBtn.disabled = true;
        }

        refreshAllViews();

        console.log("Firebase live parking data:", data);
      },

      (error) => {
        console.error("Firebase read error:", error);

        if (sourceLabel) {
          sourceLabel.textContent = "Firebase Read Failed";
        }
      }
    );

  } catch (error) {
    console.error("Firebase connection error:", error);

    if (sourceLabel) {
      sourceLabel.textContent = "Firebase Connection Failed";
    }
  }
}

// ============================================================================
// 14. GOOGLE MAPS JAVASCRIPT API
// ============================================================================

function getMapsApiKey() {
  if (
    typeof import.meta !== "undefined" &&
    import.meta.env &&
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY
  ) {
    return import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  }

  return "";
}

function loadGoogleMapsBootstrap(apiKey) {
  if (
    window.google &&
    window.google.maps &&
    typeof window.google.maps.importLibrary === "function"
  ) {
    return;
  }

  ((g) => {
    let h;
    let a;
    let k;

    const p = "The Google Maps JavaScript API";
    const c = "google";
    const l = "importLibrary";
    const q = "__ib__";

    const m = document;
    const b = window;

    b = b[c] || (b[c] = {});

    const d = b.maps || (b.maps = {});
    const r = new Set();
    const e = new URLSearchParams();

    const u = () =>
      h ||
      (h = new Promise(async (resolve, reject) => {
        a = m.createElement("script");

        e.set("libraries", [...r] + "");

        for (k in g) {
          e.set(
            k.replace(/[A-Z]/g, (t) => "_" + t[0].toLowerCase()),
            g[k]
          );
        }

        e.set("callback", c + ".maps." + q);

        a.src =
          `https://maps.${c}apis.com/maps/api/js?` + e;

        d[q] = resolve;

        a.onerror = () => {
          h = reject(Error(p + " could not load."));
        };

        a.nonce =
          m.querySelector("script[nonce]")?.nonce || "";

        m.head.append(a);
      }));

    if (d[l]) {
      console.warn(p + " only loads once. Ignoring:", g);
    } else {
      d[l] = (f, ...n) => r.add(f) && u().then(() => d[l](f, ...n));
    }

  })({
    key: apiKey,
    v: "weekly"
  });
}

// ============================================================================
// 15. GOOGLE MAP PIN
// ============================================================================

function createPinElement(slot) {
  const pin = document.createElement("div");

  pin.style.display = "flex";
  pin.style.alignItems = "center";
  pin.style.gap = "6px";
  pin.style.padding = "6px 10px";
  pin.style.borderRadius = "8px";
  pin.style.fontFamily = "Plus Jakarta Sans, sans-serif";
  pin.style.fontSize = "12px";
  pin.style.fontWeight = "700";
  pin.style.color = "#ffffff";

  pin.style.backgroundColor = slot.occupied
    ? "#dc2626"
    : "#16a34a";

  pin.style.border = "2px solid #ffffff";
  pin.style.boxShadow = "0 4px 12px rgba(2, 6, 23, 0.55)";
  pin.style.cursor = "pointer";

  pin.textContent = `S${slot.number} · ${slot.occupied ? "FULL" : "OPEN"}`;

  return pin;
}

// ============================================================================
// 16. MAP INFO WINDOW
// ============================================================================

function buildInfoWindowNode(slot) {
  const wrap = document.createElement("div");

  wrap.style.fontFamily = "DM Sans, sans-serif";
  wrap.style.padding = "4px";
  wrap.style.color = "#0f172a";
  wrap.style.minWidth = "180px";

  const heading = document.createElement("strong");

  heading.textContent = `${slot.title} (${slot.zone})`;
  heading.style.display = "block";
  heading.style.marginBottom = "4px";

  const status = document.createElement("div");

  status.textContent =
    `Status: ${slot.occupied ? "OCCUPIED" : "AVAILABLE"}`;

  status.style.fontWeight = "700";

  status.style.color = slot.occupied
    ? "#b91c1c"
    : "#15803d";

  status.style.marginBottom = "4px";

  const sensor = document.createElement("div");

  sensor.textContent =
    `Node: ${slot.sensorId} · ${slot.distanceCm} cm`;

  sensor.style.fontSize = "12px";
  sensor.style.color = "#475569";

  wrap.appendChild(heading);
  wrap.appendChild(status);
  wrap.appendChild(sensor);

  return wrap;
}

// ============================================================================
// 17. GOOGLE MAP FALLBACK
// ============================================================================

function showMapFallback(reason) {
  const mapEl = document.getElementById("google-map");
  const fallbackEl = document.getElementById("map-fallback");
  const reasonEl = document.getElementById("map-fallback-reason");

  if (mapEl) {
    mapEl.classList.add("hidden");
  }

  if (fallbackEl) {
    fallbackEl.classList.remove("hidden");
  }

  if (reasonEl && reason) {
    reasonEl.textContent = reason;
  }
}

// ============================================================================
// 18. INITIALIZE GOOGLE MAP
// ============================================================================

async function initGoogleMap() {
  const mapEl = document.getElementById("google-map");

  if (!mapEl) return;

  const apiKey = getMapsApiKey();

  if (!apiKey) {
    showMapFallback(
      "Google Maps API key not detected. Configure VITE_GOOGLE_MAPS_API_KEY to display interactive map tiles."
    );

    return;
  }

  try {
    loadGoogleMapsBootstrap(apiKey);

    const [
      { Map, InfoWindow },
      { AdvancedMarkerElement },
      { ColorScheme }
    ] = await Promise.all([
      google.maps.importLibrary("maps"),
      google.maps.importLibrary("marker"),
      google.maps.importLibrary("core")
    ]);

    googleMap = new Map(mapEl, {
      center: PARKING_CENTER,
      zoom: 19,
      mapId: "DEMO_MAP_ID",
      colorScheme: ColorScheme.DARK,
      gestureHandling: "cooperative",
      mapTypeControl: true,
      streetViewControl: false,
      internalUsageAttributionIds: [
        "gmp_mcp_codeassist_v1_aistudio"
      ]
    });

    sharedInfoWindow = new InfoWindow({
      maxWidth: 280
    });

    getSlotList().forEach((slot) => {
      const marker = new AdvancedMarkerElement({
        map: googleMap,

        position: {
          lat: slot.lat,
          lng: slot.lng
        },

        title:
          `${slot.title} - ${slot.occupied ? "OCCUPIED" : "AVAILABLE"}`
      });

      marker.append(createPinElement(slot));

      marker.addListener("click", () => {
        const latest =
          getSlotList().find((s) => s.key === slot.key) || slot;

        sharedInfoWindow.setContent(
          buildInfoWindowNode(latest)
        );

        sharedInfoWindow.open({
          map: googleMap,
          anchor: marker
        });
      });

      mapMarkers.set(slot.key, marker);
    });

  } catch (error) {
    console.warn("Google Maps initialization failed:", error);

    showMapFallback(
      "Unable to load Google Maps. Please verify your network connection or API key."
    );
  }
}

// ============================================================================
// 19. UPDATE GOOGLE MAP MARKERS
// ============================================================================

function syncMapMarkers(slots) {
  if (!googleMap || mapMarkers.size === 0) return;

  slots.forEach((slot) => {
    const marker = mapMarkers.get(slot.key);

    if (!marker) return;

    marker.replaceChildren(createPinElement(slot));

    marker.title =
      `${slot.title} - ${slot.occupied ? "OCCUPIED" : "AVAILABLE"}`;
  });
}

// ============================================================================
// 20. FOCUS MAP SLOT
// ============================================================================

function focusMapSlot(slotKey) {
  const slot = getSlotList().find((s) => s.key === slotKey);

  const statusEl = document.getElementById("geo-status-text");

  if (!slot) return;

  if (statusEl) {
    statusEl.textContent =
      `Focused on ${slot.title} (${slot.zone}) — Currently ${slot.occupied ? "OCCUPIED" : "AVAILABLE"}`;
  }

  if (!googleMap) return;

  googleMap.panTo({
    lat: slot.lat,
    lng: slot.lng
  });

  googleMap.setZoom(20);

  const marker = mapMarkers.get(slotKey);

  if (marker && sharedInfoWindow) {
    sharedInfoWindow.setContent(
      buildInfoWindowNode(slot)
    );

    sharedInfoWindow.open({
      map: googleMap,
      anchor: marker
    });
  }
}

// ============================================================================
// 21. CURRENT USER LOCATION
// ============================================================================

function locateCurrentUser() {
  const statusEl = document.getElementById("geo-status-text");

  if (!navigator.geolocation) {
    if (statusEl) {
      statusEl.textContent =
        "Geolocation is not supported by this browser.";
    }

    return;
  }

  if (statusEl) {
    statusEl.textContent = "Detecting your current position...";
  }

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const userCoords = {
        lat: position.coords.latitude,
        lng: position.coords.longitude
      };

      if (statusEl) {
        statusEl.textContent =
          `Current location: ${userCoords.lat.toFixed(4)}°, ${userCoords.lng.toFixed(4)}°`;
      }

      if (!googleMap) return;

      googleMap.panTo(userCoords);
      googleMap.setZoom(17);

      const { AdvancedMarkerElement } =
        await google.maps.importLibrary("marker");

      if (!userLocationMarker) {
        const dot = document.createElement("div");

        dot.style.width = "16px";
        dot.style.height = "16px";
        dot.style.borderRadius = "50%";
        dot.style.backgroundColor = "#38bdf8";
        dot.style.border = "3px solid #ffffff";
        dot.style.boxShadow =
          "0 0 12px rgba(56, 189, 248, 0.8)";

        userLocationMarker = new AdvancedMarkerElement({
          map: googleMap,
          position: userCoords,
          title: "Your Current Location"
        });

        userLocationMarker.append(dot);

      } else {
        userLocationMarker.position = userCoords;
      }
    },

    () => {
      if (statusEl) {
        statusEl.textContent =
          "Location access denied. Showing SmartPark Hub Alpha.";
      }
    }
  );
}

// ============================================================================
// 22. AI PARKING PREDICTION VISUALIZATION
// ============================================================================

function renderDemandCurveSvg(curveValues) {
  const container = document.getElementById("demand-svg-container");

  if (!container) return;

  const width = 520;
  const height = 200;
  const padX = 18;
  const padY = 18;

  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const points = curveValues.map((val, idx) => {
    const x =
      padX + (idx / (curveValues.length - 1)) * plotW;

    const y =
      padY + plotH - (val / 100) * plotH;

    return {
      x,
      y,
      val
    };
  });

  const linePath = points
    .map((p, i) =>
      `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    )
    .join(" ");

  const areaPath =
    `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(height - padY).toFixed(1)} L ${points[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`;

  const circles = points
    .map(
      (p) =>
        `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="#38bdf8" stroke="#050a18" stroke-width="2" />`
    )
    .join("");

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}"
      width="100%" height="200"
      role="img"
      aria-label="24-hour parking demand curve">

      <defs>
        <linearGradient id="demandAreaGrad"
          x1="0" y1="0" x2="0" y2="1">

          <stop offset="0%"
            stop-color="#38bdf8"
            stop-opacity="0.42" />

          <stop offset="100%"
            stop-color="#2563eb"
            stop-opacity="0.02" />

        </linearGradient>
      </defs>

      <line x1="${padX}" y1="${padY}"
        x2="${width - padX}" y2="${padY}"
        stroke="rgba(148,163,184,0.14)"
        stroke-dasharray="4 4" />

      <line x1="${padX}" y1="${height / 2}"
        x2="${width - padX}" y2="${height / 2}"
        stroke="rgba(148,163,184,0.14)"
        stroke-dasharray="4 4" />

      <line x1="${padX}" y1="${height - padY}"
        x2="${width - padX}" y2="${height - padY}"
        stroke="rgba(148,163,184,0.22)" />

      <path d="${areaPath}"
        fill="url(#demandAreaGrad)" />

      <path d="${linePath}"
        fill="none"
        stroke="#38bdf8"
        stroke-width="3"
        stroke-linecap="round"
        stroke-linejoin="round" />

      ${circles}

    </svg>
  `;
}

// ============================================================================
// 23. RENDER PREDICTIONS
// ============================================================================

function renderPredictions() {
  const profile = PREDICTION_PROFILES[selectedDay];

  const current = profile.windows[selectedWindow];

  if (!current) return;

  const availSpacesEl =
    document.getElementById("pred-available-spaces");

  const demandEl =
    document.getElementById("pred-demand-level");

  const availPctEl =
    document.getElementById("pred-availability-pct");

  const peakHoursEl =
    document.getElementById("pred-peak-hours");

  const insightEl =
    document.getElementById("pred-insight");

  const curveLabelEl =
    document.getElementById("curve-day-label");

  const barChartEl =
    document.getElementById("prediction-bar-chart");

  if (availSpacesEl) {
    availSpacesEl.textContent = `${current.availableSpaces} of 4`;
  }

  if (demandEl) {
    demandEl.textContent = current.demand;
  }

  if (availPctEl) {
    availPctEl.textContent = `${current.availabilityPct}%`;
  }

  if (peakHoursEl) {
    peakHoursEl.textContent = profile.peakHours;
  }

  if (insightEl) {
    insightEl.textContent = current.insight;
  }

  if (curveLabelEl) {
    curveLabelEl.textContent = profile.label;
  }

  if (barChartEl) {
    const keys = [
      "morning",
      "midday",
      "afternoon",
      "evening"
    ];

    barChartEl.innerHTML = keys
      .map((key) => {
        const w = profile.windows[key];

        return `
          <div class="chart-row">

            <span class="chart-label">
              ${w.label}
            </span>

            <div class="chart-track">
              <div class="chart-bar"
                style="width: ${w.availabilityPct}%">
              </div>
            </div>

            <span class="chart-val tabular-nums">
              ${w.availableSpaces} / 4 free
            </span>

          </div>
        `;
      })
      .join("");
  }

  renderDemandCurveSvg(profile.hourlyCurve);
}

// ============================================================================
// 24. AUTH MODAL
// ============================================================================

function setupAuthModal() {
  const modal = document.getElementById("auth-modal");

  const openBtn = document.getElementById("auth-open-btn");

  const mobileOpenBtn =
    document.getElementById("mobile-auth-btn");

  const closeBtn =
    document.getElementById("auth-close-btn");

  const tabGroup =
    document.getElementById("auth-tab-group");

  const nameGroup =
    document.getElementById("auth-name-group");

  const submitBtn =
    document.getElementById("auth-submit-btn");

  const form =
    document.getElementById("auth-form");

  const errorEl =
    document.getElementById("auth-error");

  if (!modal || !form) return;

  let authMode = "login";

  const openModal = () => {
    modal.classList.remove("hidden");

    if (errorEl) {
      errorEl.textContent = "";
    }
  };

  const closeModal = () => {
    modal.classList.add("hidden");
  };

  if (openBtn) {
    openBtn.addEventListener("click", openModal);
  }

  if (mobileOpenBtn) {
    mobileOpenBtn.addEventListener("click", openModal);
  }

  if (closeBtn) {
    closeBtn.addEventListener("click", closeModal);
  }

  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      closeModal();
    }
  });

  if (tabGroup) {
    tabGroup.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-auth-mode]");

      if (!btn) return;

      authMode =
        btn.getAttribute("data-auth-mode") || "login";

      tabGroup.querySelectorAll(".seg-btn").forEach((b) => {
        b.classList.remove("active");
      });

      btn.classList.add("active");

      if (authMode === "signup") {
        if (nameGroup) {
          nameGroup.classList.remove("hidden");
        }

        if (submitBtn) {
          submitBtn.textContent = "Create Account";
        }

      } else {
        if (nameGroup) {
          nameGroup.classList.add("hidden");
        }

        if (submitBtn) {
          submitBtn.textContent = "Sign In";
        }
      }

      if (errorEl) {
        errorEl.textContent = "";
      }
    });
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const fullName =
      document.getElementById("auth-fullname").value.trim();

    const email =
      document.getElementById("auth-email").value.trim();

    const password =
      document.getElementById("auth-password").value;

    if (authMode === "signup" && fullName.length < 2) {
      errorEl.textContent = "Please enter your full name.";
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errorEl.textContent = "Please enter a valid email address.";
      return;
    }

    if (password.length < 6) {
      errorEl.textContent =
        "Password must be at least 6 characters.";

      return;
    }

    const displayHandle = email.split("@")[0];

    if (openBtn) {
      openBtn.textContent = `Account: ${displayHandle}`;
    }

    if (mobileOpenBtn) {
      mobileOpenBtn.textContent = `Account: ${displayHandle}`;
    }

    form.reset();

    closeModal();
  });
}

// ============================================================================
// 25. CONTACT FORM
// ============================================================================

function setupContactForm() {
  const form = document.getElementById("contact-form");

  if (!form) return;

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const nameInput =
      document.getElementById("contact-name");

    const emailInput =
      document.getElementById("contact-email");

    const msgInput =
      document.getElementById("contact-message");

    const errName =
      document.getElementById("err-contact-name");

    const errEmail =
      document.getElementById("err-contact-email");

    const errMsg =
      document.getElementById("err-contact-message");

    const successEl =
      document.getElementById("contact-success");

    errName.textContent = "";
    errEmail.textContent = "";
    errMsg.textContent = "";

    successEl.classList.add("hidden");

    let valid = true;

    if (nameInput.value.trim().length < 2) {
      errName.textContent = "Please enter your name.";
      valid = false;
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        emailInput.value.trim()
      )
    ) {
      errEmail.textContent =
        "Please enter a valid email address.";

      valid = false;
    }

    if (msgInput.value.trim().length < 8) {
      errMsg.textContent =
        "Please enter a message of at least 8 characters.";

      valid = false;
    }

    if (!valid) return;

    successEl.classList.remove("hidden");

    form.reset();
  });
}

// ============================================================================
// 26. APPLICATION INITIALIZATION
// ============================================================================

document.addEventListener("DOMContentLoaded", () => {
  refreshAllViews();

  renderPredictions();

  setupAuthModal();

  setupContactForm();

  connectFirebaseRealtimeDatabase();

  void initGoogleMap();

  // Mobile navigation

  const menuToggle =
    document.getElementById("mobile-menu-toggle");

  const mobileDrawer =
    document.getElementById("mobile-nav-drawer");

  if (menuToggle && mobileDrawer) {
    menuToggle.addEventListener("click", () => {
      const hidden =
        mobileDrawer.classList.toggle("hidden");

      menuToggle.setAttribute(
        "aria-expanded",
        String(!hidden)
      );
    });

    mobileDrawer.querySelectorAll("a, button").forEach((item) => {
      item.addEventListener("click", () => {
        mobileDrawer.classList.add("hidden");

        menuToggle.setAttribute(
          "aria-expanded",
          "false"
        );
      });
    });
  }

  // Parking slot buttons

  const slotsGrid =
    document.getElementById("slots-grid");

  if (slotsGrid) {
    slotsGrid.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-toggle-key]");

      if (!btn || btn.disabled) return;

      toggleSlot(btn.getAttribute("data-toggle-key"));
    });
  }

  // Slot filters

  const filterGroup =
    document.getElementById("slot-filter-group");

  if (filterGroup) {
    filterGroup.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-filter]");

      if (!btn) return;

      currentFilter =
        btn.getAttribute("data-filter") || "all";

      filterGroup.querySelectorAll(".seg-btn").forEach((b) => {
        b.classList.remove("active");
      });

      btn.classList.add("active");

      renderSlotCards(getSlotList());
    });
  }

  // Simulation button

  const simBtn =
    document.getElementById("sim-toggle-btn");

  if (simBtn) {
    simBtn.addEventListener("click", toggleSimulation);
  }

  // Reset button

  const resetBtn =
    document.getElementById("reset-slots-btn");

  if (resetBtn) {
    resetBtn.addEventListener("click", resetSlots);
  }

  // Map slot buttons

  const mapSlotBtns =
    document.getElementById("map-slot-buttons");

  if (mapSlotBtns) {
    mapSlotBtns.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-map-slot]");

      if (!btn) return;

      focusMapSlot(
        btn.getAttribute("data-map-slot")
      );
    });
  }

  // Center map button

  const centerBtn =
    document.getElementById("center-lot-btn");

  if (centerBtn) {
    centerBtn.addEventListener("click", () => {
      const statusEl =
        document.getElementById("geo-status-text");

      if (statusEl) {
        statusEl.textContent =
          "SmartPark Hub Alpha · Click any slot marker to inspect live sensor status";
      }

      if (googleMap) {
        googleMap.panTo(PARKING_CENTER);

        googleMap.setZoom(19);

        if (sharedInfoWindow) {
          sharedInfoWindow.close();
        }
      }
    });
  }

  // Locate user button

  const locateBtn =
    document.getElementById("locate-me-btn");

  if (locateBtn) {
    locateBtn.addEventListener("click", locateCurrentUser);
  }

  // Prediction day selection

  const dayGroup =
    document.getElementById("day-type-group");

  if (dayGroup) {
    dayGroup.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-day]");

      if (!btn) return;

      selectedDay =
        btn.getAttribute("data-day") || "weekday";

      dayGroup.querySelectorAll(".seg-btn").forEach((b) => {
        b.classList.remove("active");
      });

      btn.classList.add("active");

      renderPredictions();
    });
  }

  // Prediction time window selection

  const windowGroup =
    document.getElementById("time-window-group");

  if (windowGroup) {
    windowGroup.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-window]");

      if (!btn) return;

      selectedWindow =
        btn.getAttribute("data-window") || "morning";

      windowGroup.querySelectorAll(".window-btn").forEach((b) => {
        b.classList.remove("active");
      });

      btn.classList.add("active");

      renderPredictions();
    });
  }
});
