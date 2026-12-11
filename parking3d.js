
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

// =======================================
// ParkSafe AI - 3D Parking Simulator
// =======================================

const container = document.getElementById("parking-3d-container");
const vehicleSelect = document.getElementById("vehicle-type");
const slotSelect = document.getElementById("sim-slot");
const parkButton = document.getElementById("park-vehicle-btn");
const removeButton = document.getElementById("remove-vehicle-btn");
const statusText = document.getElementById("parking-3d-status");
const slotsDisplay = document.getElementById("parking-3d-slots");

if (!container) {
  console.error("3D parking container not found.");
} else {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#dce5ed");

  const camera = new THREE.PerspectiveCamera(
    45,
    container.clientWidth / container.clientHeight,
    0.1,
    100
  );

  camera.position.set(0, 13, 15);
  camera.lookAt(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({
    antialias: true
  });

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  container.appendChild(renderer.domElement);

  // Lighting
  const ambientLight = new THREE.HemisphereLight(
    0xffffff,
    0x667788,
    2
  );
  scene.add(ambientLight);

  const sunlight = new THREE.DirectionalLight(0xffffff, 2);
  sunlight.position.set(-5, 12, 8);
  sunlight.castShadow = true;
  scene.add(sunlight);

  // Materials
  const materials = {
    ground: new THREE.MeshStandardMaterial({ color: "#cbd3d9" }),
    road: new THREE.MeshStandardMaterial({ color: "#424c56" }),
    white: new THREE.MeshStandardMaterial({ color: "#ffffff" }),
    green: new THREE.MeshStandardMaterial({ color: "#20a464" }),
    red: new THREE.MeshStandardMaterial({ color: "#dc4545" }),
    yellow: new THREE.MeshStandardMaterial({ color: "#f3c64e" }),
    glass: new THREE.MeshStandardMaterial({
      color: "#a9d6e8",
      metalness: 0.25,
      roughness: 0.2
    })
  };

  // Ground
  function addBox(name, width, height, depth, material, x, y, z) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      material
    );

    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    return mesh;
  }

  addBox("parking-floor", 13, 0.2, 16, materials.ground, 0, -0.15, 0);

  // Entrance road
  addBox("entrance-road", 13, 0.05, 5, materials.road, 0, 0, 5.2);

  // Road centre markings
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

  // Entrance boundary
  addBox("left-boundary", 0.12, 0.35, 15, materials.white, -6.3, 0.08, 0);
  addBox("right-boundary", 0.12, 0.35, 15, materials.white, 6.3, 0.08, 0);

  // Parking slot data
  const slotKeys = ["slot1", "slot2", "slot3", "slot4"];
  const slotPositions = [-4.5, -1.5, 1.5, 4.5];

  const parkingSlots = {};
  const parkedVehicles = {};
  const animations = {};

  // Draw four parking spaces
  slotKeys.forEach((key, index) => {
    const x = slotPositions[index];

    const outline = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.035, 4),
      materials.green
    );

    outline.position.set(x, 0.03, -1.1);
    scene.add(outline);

    // Parking divider lines
    const lineMaterial = materials.white;

    [-1.3, 1.3].forEach((offset) => {
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.04, 4),
        lineMaterial
      );

      line.position.set(x + offset, 0.05, -1.1);
      scene.add(line);
    });

    const backLine = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.04, 0.07),
      lineMaterial
    );

    backLine.position.set(x, 0.05, -3.1);
    scene.add(backLine);

    parkingSlots[key] = {
      x,
      z: -1.1,
      outline
    };
  });

  // Vehicle creation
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

    // Wheels
    const wheelMaterial = new THREE.MeshStandardMaterial({
      color: "#20252b"
    });

    [-0.58, 0.58].forEach((x) => {
      [-0.68, 0.68].forEach((z) => {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.23, 0.23, 0.13, 20),
          wheelMaterial
        );

        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.32, z);
        car.add(wheel);
      });
    });

    return car;
  }

  function createBike() {
    const bike = new THREE.Group();

    const darkMaterial = new THREE.MeshStandardMaterial({
      color: "#20252b"
    });

    const redMaterial = new THREE.MeshStandardMaterial({
      color: "#e34d42",
      metalness: 0.2
    });

    // Wheels
    [-0.55, 0.55].forEach((z) => {
      const wheel = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.07, 10, 24),
        darkMaterial
      );

      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(0, 0.34, z);
      bike.add(wheel);
    });

    // Main frame and seat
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

  // =======================================
  // Firebase Realtime Database Connection
  // =======================================

  const FIREBASE_DATABASE_URL =
    "https://smartparking-database-default-rtdb.asia-southeast1.firebasedatabase.app";

  let firebaseParkingData = {};

  function syncSimulatorFromFirebase(data) {
    if (!data || typeof data !== "object") return;

    firebaseParkingData = { ...firebaseParkingData, ...data };

    slotKeys.forEach((key) => {
      const occupied =
        String(firebaseParkingData[key] || "AVAILABLE").toUpperCase() === "OCCUPIED";

      if (occupied && !parkedVehicles[key]) {
        const vehicle = createCar();
        vehicle.position.set(
          parkingSlots[key].x,
          0,
          parkingSlots[key].z
        );
        scene.add(vehicle);
        parkedVehicles[key] = vehicle;
      }

      if (!occupied && parkedVehicles[key]) {
        scene.remove(parkedVehicles[key]);
        delete parkedVehicles[key];
      }
    });

    updateSlotDisplay();
  }

  const firebaseStream = new EventSource(
    `${FIREBASE_DATABASE_URL}/parking.json`
  );

  firebaseStream.addEventListener("put", (event) => {
    try {
      const payload = JSON.parse(event.data);

      if (payload.path === "/") {
        syncSimulatorFromFirebase(payload.data);
      } else {
        const match = payload.path.match(/^\/(slot[1-4])$/);

        if (match) {
          syncSimulatorFromFirebase({
            [match[1]]: payload.data
          });
        }
      }
    } catch (error) {
      console.error("3D Firebase sync error:", error);
    }
  });

  firebaseStream.onerror = (error) => {
    console.error("3D Firebase connection error:", error);
    statusText.textContent = "Firebase connection error.";
  };

  // Update slot colours
  function updateSlotDisplay() {
    slotKeys.forEach((key) => {
      const occupied = Boolean(parkedVehicles[key]);

      parkingSlots[key].outline.material = occupied
        ? materials.red
        : materials.green;
    });

    slotsDisplay.innerHTML = slotKeys.map((key, index) => {
      const occupied = Boolean(parkedVehicles[key]);

      return `
        <div class="parking-3d-slot ${occupied ? "occupied" : "available"}">
          <strong>Parking 0${index + 1}</strong>
          <span>${occupied ? "OCCUPIED" : "AVAILABLE"}</span>
        </div>
      `;
    }).join("");

    Array.from(slotSelect.options).forEach((option) => {
      option.disabled = Boolean(parkedVehicles[option.value]);
    });

    const firstAvailable = slotKeys.find(
      (key) => !parkedVehicles[key]
    );

    if (firstAvailable && parkedVehicles[slotSelect.value]) {
      slotSelect.value = firstAvailable;
    }
  }

  // Animate vehicle movement
  function animateVehicle(vehicle, startZ, endZ, onComplete) {
    const duration = 2200;
    const startTime = performance.now();

    function move(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      const smooth = progress * progress * (3 - 2 * progress);

      vehicle.position.z = startZ + (endZ - startZ) * smooth;

      if (progress < 1) {
        requestAnimationFrame(move);
      } else if (onComplete) {
        onComplete();
      }
    }

    requestAnimationFrame(move);
  }

  // Park vehicle
  parkButton.addEventListener("click", () => {
    const slotKey = slotSelect.value;
    const vehicleType = vehicleSelect.value;
    const slot = parkingSlots[slotKey];

    if (!slot) return;

    if (parkedVehicles[slotKey]) {
      statusText.textContent = "This parking slot is already occupied.";
      return;
    }

    const vehicle = vehicleType === "BIKE"
      ? createBike()
      : createCar();

    vehicle.position.set(slot.x, 0, 7);
    scene.add(vehicle);

    parkedVehicles[slotKey] = vehicle;
    animations[slotKey] = true;

    updateSlotDisplay();

    statusText.textContent =
      `${vehicleType} is entering and moving to ${slotKey.toUpperCase()}...`;

    animateVehicle(vehicle, 7, slot.z, () => {
      animations[slotKey] = false;
      statusText.textContent =
        `${vehicleType} successfully parked in ${slotKey.toUpperCase()}.`;
    });
  });

  // Remove vehicle
  removeButton.addEventListener("click", () => {
    const slotKey = slotSelect.value;
    const vehicle = parkedVehicles[slotKey];

    if (!vehicle) {
      statusText.textContent = "There is no vehicle in this parking slot.";
      return;
    }

    if (animations[slotKey]) {
      statusText.textContent = "Please wait for the vehicle movement to finish.";
      return;
    }

    animations[slotKey] = true;

    statusText.textContent =
      `Vehicle is leaving ${slotKey.toUpperCase()}...`;

    animateVehicle(vehicle, vehicle.position.z, 7, () => {
      scene.remove(vehicle);

      delete parkedVehicles[slotKey];
      delete animations[slotKey];

      updateSlotDisplay();

      statusText.textContent =
        `${slotKey.toUpperCase()} is now available.`;
    });
  });

  // Initial slot display
  updateSlotDisplay();

  // Responsive rendering
  function resizeScene() {
    const width = container.clientWidth;
    const height = container.clientHeight;

    if (!width || !height) return;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    renderer.setSize(width, height);
  }

  window.addEventListener("resize", resizeScene);

  // Render loop
  function render() {
    requestAnimationFrame(render);
    renderer.render(scene, camera);
  }

  render();
}
