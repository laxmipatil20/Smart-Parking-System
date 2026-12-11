
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

// ================================================
// ParkSafe AI - 3D Parking Simulator
// Firebase + Demo + Vehicle Entry / Exit
// ================================================

const FIREBASE_URL =
  "https://smartparking-database-default-rtdb.asia-southeast1.firebasedatabase.app";

const PARKING_URL = `${FIREBASE_URL}/parking`;
const COMMAND_URL = `${FIREBASE_URL}/commands/parking`;

const container = document.getElementById("parking-3d-container");
const vehicleSelect = document.getElementById("vehicle-type");
const slotSelect = document.getElementById("sim-slot");
const parkButton = document.getElementById("park-vehicle-btn");
const removeButton = document.getElementById("remove-vehicle-btn");
const statusText = document.getElementById("parking-3d-status");
const slotsDisplay = document.getElementById("parking-3d-slots");

const slotKeys = ["slot1", "slot2", "slot3", "slot4"];
const slotPositions = [-4.5, -1.5, 1.5, 4.5];

const parkedVehicles = {};
const animations = {};
const parkingSlots = {};

let firebaseReady = false;
let firebaseStream = null;
let updatingFromFirebase = false;

// ================================================
// STATUS
// ================================================

function setStatus(message) {
  if (statusText) {
    statusText.textContent = message;
  }
}

// ================================================
// CHECK CONTAINER
// ================================================

if (!container) {
  console.error("3D parking container not found.");
  setStatus("3D parking container not found.");
} else {

  // ==============================================
  // THREE.JS SCENE
  // ==============================================

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#dce5ed");

  const width = Math.max(container.clientWidth, 300);
  const height = Math.max(container.clientHeight, 350);

  const camera = new THREE.PerspectiveCamera(
    45,
    width / height,
    0.1,
    100
  );

  camera.position.set(0, 13, 15);
  camera.lookAt(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false
  });

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio || 1, 2)
  );

  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  container.appendChild(renderer.domElement);

  // ==============================================
  // LIGHTING
  // ==============================================

  scene.add(
    new THREE.HemisphereLight(
      0xffffff,
      0x667788,
      2
    )
  );

  const sunlight = new THREE.DirectionalLight(
    0xffffff,
    2
  );

  sunlight.position.set(-5, 12, 8);
  sunlight.castShadow = true;
  scene.add(sunlight);

  // ==============================================
  // MATERIALS
  // ==============================================

  const materials = {
    ground: new THREE.MeshStandardMaterial({
      color: "#cbd3d9"
    }),

    road: new THREE.MeshStandardMaterial({
      color: "#424c56"
    }),

    white: new THREE.MeshStandardMaterial({
      color: "#ffffff"
    }),

    green: new THREE.MeshStandardMaterial({
      color: "#20a464"
    }),

    red: new THREE.MeshStandardMaterial({
      color: "#dc4545"
    }),

    glass: new THREE.MeshStandardMaterial({
      color: "#a9d6e8",
      metalness: 0.25,
      roughness: 0.2
    })
  };

  // ==============================================
  // BOX CREATION
  // ==============================================

  function addBox(
    name,
    w,
    h,
    d,
    material,
    x,
    y,
    z
  ) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      material
    );

    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    scene.add(mesh);
    return mesh;
  }

  // ==============================================
  // PARKING FLOOR
  // ==============================================

  addBox(
    "parking-floor",
    13,
    0.2,
    16,
    materials.ground,
    0,
    -0.15,
    0
  );

  addBox(
    "entrance-road",
    13,
    0.05,
    5,
    materials.road,
    0,
    0,
    5.2
  );

  for (let i = 0; i < 5; i++) {
    addBox(
      "road-marking",
      0.12,
      0.025,
      0.65,
      materials.white,
      0,
      0.04,
      3.5 + i * 0.9
    );
  }

  addBox(
    "left-boundary",
    0.12,
    0.35,
    15,
    materials.white,
    -6.3,
    0.08,
    0
  );

  addBox(
    "right-boundary",
    0.12,
    0.35,
    15,
    materials.white,
    6.3,
    0.08,
    0
  );

  // ==============================================
  // FOUR PARKING SLOTS
  // ==============================================

  slotKeys.forEach((key, index) => {
    const x = slotPositions[index];

    const outline = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.035, 4),
      materials.green
    );

    outline.position.set(x, 0.03, -1.1);
    scene.add(outline);

    [-1.3, 1.3].forEach((offset) => {
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.04, 4),
        materials.white
      );

      line.position.set(
        x + offset,
        0.05,
        -1.1
      );

      scene.add(line);
    });

    const backLine = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.04, 0.07),
      materials.white
    );

    backLine.position.set(x, 0.05, -3.1);
    scene.add(backLine);

    parkingSlots[key] = {
      x,
      z: -1.1,
      outline
    };
  });

  // ==============================================
  // CAR MODEL
  // ==============================================

  function createCar() {
    const car = new THREE.Group();

    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: "#2878d0",
      metalness: 0.25,
      roughness: 0.35
    });

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.48, 2.05),
      bodyMaterial
    );

    body.position.y = 0.55;
    body.castShadow = true;
    car.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.42, 1.05),
      materials.glass
    );

    cabin.position.set(0, 0.98, -0.12);
    car.add(cabin);

    const wheelMaterial = new THREE.MeshStandardMaterial({
      color: "#20252b"
    });

    [-0.58, 0.58].forEach((x) => {
      [-0.68, 0.68].forEach((z) => {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(
            0.23,
            0.23,
            0.13,
            20
          ),
          wheelMaterial
        );

        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.32, z);
        car.add(wheel);
      });
    });

    return car;
  }

  // ==============================================
  // BIKE MODEL
  // ==============================================

  function createBike() {
    const bike = new THREE.Group();

    const darkMaterial = new THREE.MeshStandardMaterial({
      color: "#20252b"
    });

    const redMaterial = new THREE.MeshStandardMaterial({
      color: "#e34d42",
      metalness: 0.2
    });

    [-0.55, 0.55].forEach((z) => {
      const wheel = new THREE.Mesh(
        new THREE.TorusGeometry(
          0.28,
          0.07,
          10,
          24
        ),
        darkMaterial
      );

      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(0, 0.34, z);
      bike.add(wheel);
    });

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.32, 0.85),
      redMaterial
    );

    frame.position.set(0, 0.75, 0);
    bike.add(frame);

    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.12, 0.4),
      darkMaterial
    );

    seat.position.set(0, 1, -0.18);
    bike.add(seat);

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.07, 0.08),
      darkMaterial
    );

    handle.position.set(0, 0.95, 0.55);
    bike.add(handle);

    return bike;
  }

  // ==============================================
  // VEHICLE CREATION
  // ==============================================

  function createVehicle(type) {
    return String(type).toUpperCase() === "BIKE"
      ? createBike()
      : createCar();
  }

  // ==============================================
  // SLOT DISPLAY
  // ==============================================

  function updateSlotDisplay() {
    slotKeys.forEach((key) => {
      const occupied = Boolean(parkedVehicles[key]);

      parkingSlots[key].outline.material = occupied
        ? materials.red
        : materials.green;
    });

    if (slotsDisplay) {
      slotsDisplay.innerHTML = slotKeys.map((key, index) => {
        const occupied = Boolean(parkedVehicles[key]);

        return `
          <div class="parking-3d-slot ${
            occupied ? "occupied" : "available"
          }">
            <strong>Parking 0${index + 1}</strong>
            <span>${occupied ? "OCCUPIED" : "AVAILABLE"}</span>
          </div>
        `;
      }).join("");
    }

    // Keep every slot selectable.
    // Remove operation must allow occupied slots.

    if (slotSelect) {
      Array.from(slotSelect.options).forEach((option) => {
        option.disabled = false;
      });
    }
  }

  // ==============================================
  // VEHICLE ANIMATION
  // ==============================================

  function animateVehicle(
    vehicle,
    startZ,
    endZ,
    onComplete
  ) {
    const duration = 2200;
    const startTime = performance.now();

    function move(now) {
      const progress = Math.min(
        (now - startTime) / duration,
        1
      );

      const smooth =
        progress * progress * (3 - 2 * progress);

      vehicle.position.z =
        startZ + (endZ - startZ) * smooth;

      if (progress < 1) {
        requestAnimationFrame(move);
      } else if (onComplete) {
        onComplete();
      }
    }

    requestAnimationFrame(move);
  }

  // ==============================================
  // FIREBASE HELPERS
  // ==============================================

  function isOccupied(value) {
    if (value && typeof value === "object") {
      value = value.status ?? value.occupied ?? value;
    }

    if (typeof value === "boolean") {
      return value;
    }

    return (
      String(value).toUpperCase() === "OCCUPIED" ||
      String(value).toLowerCase() === "true"
    );
  }

  function getVehicleType(value) {
    if (value && typeof value === "object") {
      return String(value.vehicleType || "CAR").toUpperCase();
    }

    return "CAR";
  }

  // ==============================================
  // APPLY FIREBASE SLOT
  // ==============================================

  function applyFirebaseSlot(key, value) {
    if (!parkingSlots[key]) return;

    const occupied = isOccupied(value);
    const existingVehicle = parkedVehicles[key];

    if (occupied && !existingVehicle) {
      const vehicle = createVehicle(getVehicleType(value));

      vehicle.position.set(
        parkingSlots[key].x,
        0,
        parkingSlots[key].z
      );

      scene.add(vehicle);
      parkedVehicles[key] = vehicle;
    }

    if (!occupied && existingVehicle) {
      scene.remove(existingVehicle);

      delete parkedVehicles[key];
      delete animations[key];
    }
  }

  function applyFirebaseParking(data) {
    updatingFromFirebase = true;

    const slots = data?.slots || data || {};

    slotKeys.forEach((key) => {
      applyFirebaseSlot(key, slots[key]);
    });

    updateSlotDisplay();
    updatingFromFirebase = false;
  }

  // ==============================================
  // LOAD FIREBASE
  // ==============================================

  async function loadFirebaseParking() {
    try {
      const response = await fetch(
        `${PARKING_URL}.json`
      );

      if (!response.ok) {
        throw new Error(
          `Firebase read failed: ${response.status}`
        );
      }

      const data = await response.json();

      applyFirebaseParking(data || {});

      firebaseReady = true;

      setStatus(
        "Connected to Firebase. Parking data loaded."
      );

    } catch (error) {
      console.error("Firebase loading error:", error);

      setStatus(
        "Firebase connection failed. Check database rules."
      );
    }
  }

  // ==============================================
  // FIREBASE REALTIME LISTENER
  // ==============================================

  function listenToFirebase() {
    if (firebaseStream) {
      firebaseStream.close();
    }

    firebaseStream = new EventSource(
      `${PARKING_URL}.json`
    );

    firebaseStream.addEventListener("put", (event) => {
      try {
        const payload = JSON.parse(event.data);

        if (!payload) return;

        const path = payload.path || "/";
        const data = payload.data;

        if (path === "/") {
          applyFirebaseParking(data || {});
        } else {
          const match = path.match(
            /^\/(?:slots\/)?(slot[1-4])$/
          );

          if (match) {
            updatingFromFirebase = true;

            applyFirebaseSlot(match[1], data);
            updateSlotDisplay();

            updatingFromFirebase = false;
          }
        }

        firebaseReady = true;

      } catch (error) {
        console.error(
          "Firebase stream parsing error:",
          error
        );
      }
    });

    firebaseStream.onerror = () => {
      setStatus(
        "Firebase realtime connection interrupted. Reconnecting..."
      );
    };
  }

  // ==============================================
  // WRITE PARKING DATA
  // ==============================================

  async function updateFirebaseSlot(
    key,
    occupied,
    vehicleType
  ) {
    if (!firebaseReady || updatingFromFirebase) {
      setStatus("Waiting for Firebase connection...");
      return false;
    }

    try {
      const response = await fetch(
        `${PARKING_URL}/${key}.json`,
        {
          method: "PUT",

          headers: {
            "Content-Type": "application/json"
          },

          body: JSON.stringify({
            status: occupied ? "OCCUPIED" : "AVAILABLE",
            occupied,
            vehicleType: occupied ? vehicleType : null,
            updatedAt: new Date().toISOString(),
            source: "website"
          })
        }
      );

      if (!response.ok) {
        throw new Error(
          `Firebase write failed: ${response.status}`
        );
      }

      return true;

    } catch (error) {
      console.error("Firebase update error:", error);

      setStatus(
        "Could not update Firebase. Check database rules."
      );

      return false;
    }
  }

  // ==============================================
  // SEND ESP32 COMMAND
  // ==============================================

  async function sendESP32Command(
    key,
    action,
    vehicleType
  ) {
    try {
      const response = await fetch(
        `${COMMAND_URL}.json`,
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json"
          },

          body: JSON.stringify({
            slot: key,
            action,
            vehicleType,
            source: "website-demo",
            timestamp: new Date().toISOString(),
            processed: false
          })
        }
      );

      if (!response.ok) {
        throw new Error("Command could not be sent.");
      }

      return true;

    } catch (error) {
      console.error("ESP32 command error:", error);

      setStatus(
        "Parking updated, but ESP32 command failed."
      );

      return false;
    }
  }

  // ==============================================
  // PARK VEHICLE
  // ==============================================

  if (parkButton) {
    parkButton.addEventListener("click", async () => {
      const slotKey = slotSelect?.value;
      const vehicleType = vehicleSelect?.value || "CAR";

      const slot = parkingSlots[slotKey];

      if (!slot) return;

      if (parkedVehicles[slotKey]) {
        setStatus(
          "This parking slot is already occupied."
        );
        return;
      }

      if (!firebaseReady) {
        setStatus("Please wait for Firebase connection.");
        return;
      }

      const updated = await updateFirebaseSlot(
        slotKey,
        true,
        vehicleType
      );

      if (!updated) return;

      await sendESP32Command(
        slotKey,
        "ENTRY",
        vehicleType
      );

      const vehicle = createVehicle(vehicleType);

      vehicle.position.set(slot.x, 0, 7);

      scene.add(vehicle);

      parkedVehicles[slotKey] = vehicle;
      animations[slotKey] = true;

      updateSlotDisplay();

      setStatus(
        `${vehicleType} is entering ${slotKey.toUpperCase()}...`
      );

      animateVehicle(
        vehicle,
        7,
        slot.z,
        () => {
          animations[slotKey] = false;

          setStatus(
            `${vehicleType} successfully parked in ${slotKey.toUpperCase()}.`
          );
        }
      );
    });
  }

  // ==============================================
  // REMOVE VEHICLE
  // ==============================================

  if (removeButton) {
    removeButton.addEventListener("click", async () => {
      const slotKey = slotSelect?.value;
      const vehicle = parkedVehicles[slotKey];

      if (!vehicle) {
        setStatus(
          "There is no vehicle in this parking slot."
        );
        return;
      }

      if (animations[slotKey]) {
        setStatus(
          "Please wait for vehicle movement to finish."
        );
        return;
      }

      if (!firebaseReady) {
        setStatus("Please wait for Firebase connection.");
        return;
      }

      const updated = await updateFirebaseSlot(
        slotKey,
        false,
        null
      );

      if (!updated) return;

      await sendESP32Command(
        slotKey,
        "EXIT",
        null
      );

      animations[slotKey] = true;

      setStatus(
        `Vehicle is leaving ${slotKey.toUpperCase()}...`
      );

      animateVehicle(
        vehicle,
        vehicle.position.z,
        7,
        () => {
          scene.remove(vehicle);

          delete parkedVehicles[slotKey];
          delete animations[slotKey];

          updateSlotDisplay();

          setStatus(
            `${slotKey.toUpperCase()} is now available.`
          );
        }
      );
    });
  }

  // ==============================================
  // RESPONSIVE RENDERING
  // ==============================================

  function resizeScene() {
    const newWidth = container.clientWidth;
    const newHeight = container.clientHeight;

    if (!newWidth || !newHeight) return;

    camera.aspect = newWidth / newHeight;
    camera.updateProjectionMatrix();

    renderer.setSize(newWidth, newHeight);
  }

  window.addEventListener("resize", resizeScene);

  // ==============================================
  // START APPLICATION
  // ==============================================

  updateSlotDisplay();

  function render() {
    requestAnimationFrame(render);
    renderer.render(scene, camera);
  }

  render();

  loadFirebaseParking().then(() => {
    if (firebaseReady) {
      listenToFirebase();

      setStatus(
        "Firebase Connected. Select a vehicle and parking slot."
      );
    }
  });

  // Cleanup connection when page is closed
  window.addEventListener("beforeunload", () => {
    if (firebaseStream) {
      firebaseStream.close();
    }
  });
}
