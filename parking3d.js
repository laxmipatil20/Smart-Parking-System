import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

// ParkSafe AI - 3D demo connected to ESP32 through Firebase.
// Data flow: Website command -> Firebase /commands/parking -> ESP32
// ESP32 publishes effective status to /parking/slots and legacy dashboard
// fields to /parking/slot1...slot4. The 3D demo never writes /parking.

const FIREBASE_URL = "https://smartparking-database-default-rtdb.asia-southeast1.firebasedatabase.app";
const PARKING_URL = `${FIREBASE_URL}/parking`;
const COMMAND_URL = `${FIREBASE_URL}/commands/parking`;

const container = document.getElementById("parking-3d-container");
const vehicleSelect = document.getElementById("vehicle-type");
const slotSelect = document.getElementById("sim-slot");
const parkButton = document.getElementById("park-vehicle-btn");
const removeButton = document.getElementById("remove-vehicle-btn");
const statusText = document.getElementById("parking-3d-status");
const slotsDisplay = document.getElementById("parking-3d-slots");

console.log("[ParkSafe] parking3d.js loaded");
console.log("[ParkSafe] Required elements:", {
  container: !!container,
  vehicleSelect: !!vehicleSelect,
  slotSelect: !!slotSelect,
  parkButton: !!parkButton,
  removeButton: !!removeButton,
  statusText: !!statusText,
  slotsDisplay: !!slotsDisplay
});

const slotKeys = ["slot1", "slot2", "slot3", "slot4"];
const slotPositions = [-4.5, -1.5, 1.5, 4.5];
const parkedVehicles = {};
const animations = {};
const parkingSlots = {};

let firebaseReady = false;
let firebaseStream = null;
let latestParking = {};

function setStatus(message) {
  if (statusText) statusText.textContent = message;
}

function isOccupied(value) {
  if (value && typeof value === "object") {
    if (typeof value.occupied === "boolean") return value.occupied;
    value = value.status ?? value.occupied;
  }
  if (typeof value === "boolean") return value;
  const s = String(value ?? "").toUpperCase();
  return s === "OCCUPIED" || s === "TRUE" || s === "1";
}

function getVehicleType(value) {
  return String(value && typeof value === "object" ? value.vehicleType || "CAR" : "CAR").toUpperCase();
}

if (!container) {
  console.error("3D parking container not found.");
  setStatus("3D parking container not found.");
} else {
  // ---------- Three.js scene ----------
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#dce5ed");

  const camera = new THREE.PerspectiveCamera(
    45, Math.max(container.clientWidth, 300) / Math.max(container.clientHeight, 350), 0.1, 100
  );
  camera.position.set(0, 13, 15);
  camera.lookAt(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(Math.max(container.clientWidth, 300), Math.max(container.clientHeight, 350));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x667788, 2));
  const sunlight = new THREE.DirectionalLight(0xffffff, 2);
  sunlight.position.set(-5, 12, 8);
  sunlight.castShadow = true;
  scene.add(sunlight);

  const materials = {
    ground: new THREE.MeshStandardMaterial({ color: "#cbd3d9" }),
    road: new THREE.MeshStandardMaterial({ color: "#424c56" }),
    white: new THREE.MeshStandardMaterial({ color: "#ffffff" }),
    green: new THREE.MeshStandardMaterial({ color: "#20a464" }),
    red: new THREE.MeshStandardMaterial({ color: "#dc4545" }),
    glass: new THREE.MeshStandardMaterial({ color: "#a9d6e8", metalness: 0.25, roughness: 0.2 })
  };

  function addBox(name, w, h, d, material, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  addBox("parking-floor", 13, 0.2, 16, materials.ground, 0, -0.15, 0);
  addBox("entrance-road", 13, 0.05, 5, materials.road, 0, 0, 5.2);
  for (let i = 0; i < 5; i++) {
    addBox("road-marking", 0.12, 0.025, 0.65, materials.white, 0, 0.04, 3.5 + i * 0.9);
  }
  addBox("left-boundary", 0.12, 0.35, 15, materials.white, -6.3, 0.08, 0);
  addBox("right-boundary", 0.12, 0.35, 15, materials.white, 6.3, 0.08, 0);

  slotKeys.forEach((key, index) => {
    const x = slotPositions[index];
    const outline = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.035, 4), materials.green);
    outline.position.set(x, 0.03, -1.1);
    scene.add(outline);
    [-1.3, 1.3].forEach(offset => {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 4), materials.white);
      line.position.set(x + offset, 0.05, -1.1);
      scene.add(line);
    });
    const backLine = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.04, 0.07), materials.white);
    backLine.position.set(x, 0.05, -3.1);
    scene.add(backLine);
    parkingSlots[key] = { x, z: -1.1, outline };
  });

  function createCar() {
    const car = new THREE.Group();
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: "#2878d0", metalness: 0.25, roughness: 0.35 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.48, 2.05), bodyMaterial);
    body.position.y = 0.55;
    body.castShadow = true;
    car.add(body);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 1.05), materials.glass);
    cabin.position.set(0, 0.98, -0.12);
    car.add(cabin);
    const wheelMaterial = new THREE.MeshStandardMaterial({ color: "#20252b" });
    [-0.58, 0.58].forEach(x => [-0.68, 0.68].forEach(z => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.13, 20), wheelMaterial);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.32, z);
      car.add(wheel);
    }));
    return car;
  }

  function createBike() {
    const bike = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: "#20252b" });
    const red = new THREE.MeshStandardMaterial({ color: "#e34d42", metalness: 0.2 });
    [-0.55, 0.55].forEach(z => {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 10, 24), dark);
      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(0, 0.34, z);
      bike.add(wheel);
    });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.32, 0.85), red);
    frame.position.set(0, 0.75, 0);
    bike.add(frame);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.4), dark);
    seat.position.set(0, 1, -0.18);
    bike.add(seat);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.07, 0.08), dark);
    handle.position.set(0, 0.95, 0.55);
    bike.add(handle);
    return bike;
  }

  function createVehicle(type) {
    return String(type).toUpperCase() === "BIKE" ? createBike() : createCar();
  }

  function updateSlotDisplay() {
    slotKeys.forEach(key => {
      const occupied = isOccupied(latestParking[key]);
      parkingSlots[key].outline.material = occupied ? materials.red : materials.green;
    });

    if (slotsDisplay) {
      slotsDisplay.innerHTML = slotKeys.map((key, index) => {
        const occupied = isOccupied(latestParking[key]);
        const type = occupied ? getVehicleType(latestParking[key]) : "";
        return `<div class="parking-3d-slot ${occupied ? "occupied" : "available"}">
          <strong>Parking 0${index + 1}</strong>
          <span>${occupied ? `OCCUPIED${type ? " · " + type : ""}` : "AVAILABLE"}</span>
        </div>`;
      }).join("");
    }
    if (slotSelect) Array.from(slotSelect.options).forEach(option => { option.disabled = false; });
  }

  function animateVehicle(vehicle, startZ, endZ, onComplete) {
    const duration = 1800;
    const startTime = performance.now();
    function move(now) {
      const p = Math.min((now - startTime) / duration, 1);
      const smooth = p * p * (3 - 2 * p);
      vehicle.position.z = startZ + (endZ - startZ) * smooth;
      if (p < 1) requestAnimationFrame(move);
      else if (onComplete) onComplete();
    }
    requestAnimationFrame(move);
  }

  function applyFirebaseSlot(key, value) {
    if (!parkingSlots[key]) return;
    latestParking[key] = value;
    const occupied = isOccupied(value);
    const existing = parkedVehicles[key];

    if (occupied && !existing) {
      const vehicle = createVehicle(getVehicleType(value));
      vehicle.position.set(parkingSlots[key].x, 0, parkingSlots[key].z);
      scene.add(vehicle);
      parkedVehicles[key] = vehicle;
    } else if (occupied && existing) {
      // Keep the already-rendered vehicle. The database remains authoritative for status.
    } else if (!occupied && existing && !animations[key]) {
      scene.remove(existing);
      delete parkedVehicles[key];
    }
    updateSlotDisplay();
  }

  function applyFirebaseParking(data) {
    const slots = data && data.slots ? data.slots : data || {};
    slotKeys.forEach(key => {
      if (Object.prototype.hasOwnProperty.call(slots, key)) {
        applyFirebaseSlot(key, slots[key]);
      } else if (Object.prototype.hasOwnProperty.call(data || {}, key)) {
        // Backward compatibility with the old flat ESP32 data format.
        applyFirebaseSlot(key, data[key]);
      }
    });
    updateSlotDisplay();
  }

  async function loadFirebaseParking() {
    try {
      const response = await fetch(`${PARKING_URL}.json`);
      if (!response.ok) throw new Error(`Firebase read failed: ${response.status}`);
      const data = await response.json();
      applyFirebaseParking(data || {});
      firebaseReady = true;
      setStatus("Firebase connected. Waiting for ESP32 parking updates.");
    } catch (error) {
      console.error("Firebase loading error:", error);
      setStatus(`Firebase read failed: ${error.message}. Check URL and database rules.`);
    }
  }


function listenToFirebase() {
  if (firebaseStream) {
    firebaseStream.close();
  }

  firebaseStream = new EventSource(`${PARKING_URL}.json`);

  // Read the latest complete parking data from Firebase
  async function syncLatestParking() {
    try {
      const response = await fetch(`${PARKING_URL}.json`);

      if (!response.ok) {
        throw new Error(`Firebase read failed: ${response.status}`);
      }

      const data = await response.json();

      applyFirebaseParking(data || {});

      firebaseReady = true;
      setStatus("Live Firebase connected. Parking status updated.");

    } catch (error) {
      console.error("Live Firebase sync error:", error);
      setStatus("Unable to refresh live parking data.");
    }
  }

  // Firebase can send either PUT or PATCH events.
  firebaseStream.addEventListener("put", syncLatestParking);
  firebaseStream.addEventListener("patch", syncLatestParking);

  firebaseStream.onopen = () => {
    setStatus("Live Firebase connection active.");
  };

  firebaseStream.onerror = () => {
    setStatus("Reconnecting to Firebase live updates...");
  };
}


  async function sendESP32Command(key, action, vehicleType) {
    try {
      const response = await fetch(`${COMMAND_URL}.json`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slot: key,
          action,
          vehicleType: vehicleType || null,
          source: "website-3d-demo",
          timestamp: Date.now(),
          processed: false
        })
      });
      const responseText = await response.text();
      if (!response.ok) throw new Error(`Command write failed: HTTP ${response.status} ${responseText}`);
      console.log("[ParkSafe] Firebase command created:", responseText);
      setStatus(`Command saved to Firebase for ${key.toUpperCase()}. Waiting for ESP32...`);
      return true;
    } catch (error) {
      console.error("[ParkSafe] ESP32 command error:", error);
      setStatus(`Firebase command failed: ${error.message}`);
      return false;
    }
  }

  if (!parkButton) console.error('[ParkSafe] Missing HTML element: #park-vehicle-btn');
  if (!removeButton) console.error('[ParkSafe] Missing HTML element: #remove-vehicle-btn');
  if (!vehicleSelect) console.error('[ParkSafe] Missing HTML element: #vehicle-type');
  if (!slotSelect) console.error('[ParkSafe] Missing HTML element: #sim-slot');

  if (parkButton) {
    parkButton.addEventListener("click", async () => {
      console.log('[ParkSafe] Park button clicked');
      const key = slotSelect?.value;
      const type = String(vehicleSelect?.value || "CAR").toUpperCase();
      const slot = parkingSlots[key];
      if (!slot) return setStatus("Please select a valid parking slot.");
      if (isOccupied(latestParking[key])) return setStatus("This slot is already occupied.");
      if (!firebaseReady) return setStatus("Waiting for Firebase connection...");
      parkButton.disabled = true;
      const sent = await sendESP32Command(key, "ENTRY", type);
      if (!sent) { parkButton.disabled = false; return; }

      const vehicle = createVehicle(type);
      vehicle.position.set(slot.x, 0, 7);
      scene.add(vehicle);
      parkedVehicles[key] = vehicle;
      animations[key] = true;
      setStatus(`${type} entry command sent to ESP32 for ${key.toUpperCase()}.`);
      animateVehicle(vehicle, 7, slot.z, () => {
        animations[key] = false;
        setStatus(`Entry command sent. Waiting for ESP32 confirmation for ${key.toUpperCase()}.`);
        updateSlotDisplay();
        parkButton.disabled = false;
      });
    });
  }

  if (removeButton) {
    removeButton.addEventListener("click", async () => {
      const key = slotSelect?.value;
      const vehicle = parkedVehicles[key];
      if (!parkingSlots[key]) return setStatus("Please select a valid parking slot.");
      if (!vehicle && !isOccupied(latestParking[key])) return setStatus("There is no vehicle in this slot.");
      if (!firebaseReady) return setStatus("Waiting for Firebase connection...");
      removeButton.disabled = true;
      const sent = await sendESP32Command(key, "EXIT", null);
      if (!sent) { removeButton.disabled = false; return; }

      if (vehicle) {
        animations[key] = true;
        setStatus(`Exit command sent to ESP32 for ${key.toUpperCase()}.`);
        animateVehicle(vehicle, vehicle.position.z, 7, () => {
          scene.remove(vehicle);
          delete parkedVehicles[key];
          animations[key] = false;
          updateSlotDisplay();
          setStatus(`Exit command sent. Waiting for ESP32 confirmation for ${key.toUpperCase()}.`);
          removeButton.disabled = false;
        });
      } else {
        removeButton.disabled = false;
        setStatus("Exit command sent. Waiting for ESP32 confirmation.");
      }
    });
  }

  function resizeScene() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener("resize", resizeScene);

  function render() {
    requestAnimationFrame(render);
    renderer.render(scene, camera);
  }

  updateSlotDisplay();
  render();
  loadFirebaseParking().then(() => {
    if (firebaseReady) listenToFirebase();
  });

  window.addEventListener("beforeunload", () => {
    if (firebaseStream) firebaseStream.close();
  });
}
