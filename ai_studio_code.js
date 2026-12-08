
async function connectFirebaseRealtimeDatabase() {
  const sourceLabel = document.getElementById("data-source-label");

  try {
    if (sourceLabel) {
      sourceLabel.textContent = "Connecting to Firebase...";
    }

    // Sign in anonymously
    await signInAnonymously(auth);

    // ESP32 sends data directly to /parking
    const parkingRef = ref(database, "parking");

    onValue(
      parkingRef,
      (snapshot) => {
        const data = snapshot.val();

        if (!data) {
          firebaseConnected = false;

          if (sourceLabel) {
            sourceLabel.textContent = "Waiting for ESP32 Data";
          }
          return;
        }

        const slots = {};
        let availableCount = 0;

        // Read all four ESP32 sensor statuses
        for (let i = 1; i <= 4; i++) {
          const key = `slot${i}`;

          const rawStatus = data[key] ?? data.slots?.[key];

          let occupied = false;

          if (typeof rawStatus === "string") {
            occupied = rawStatus.trim().toUpperCase() === "OCCUPIED";
          } else if (typeof rawStatus === "boolean") {
            occupied = rawStatus;
          } else if (rawStatus && typeof rawStatus === "object") {
            occupied = rawStatus.occupied === true;
          }

          if (!rawStatus) {
            console.warn(`Missing Firebase status for ${key}`);
          }

          if (!occupied) {
            availableCount++;
          }

          slots[key] = {
            occupied,
            distanceCm: Number(data[`distance${i}Cm`] ?? data.slots?.[key]?.distanceCm ?? 0)
          };
        }

        // Replace old website data with live Firebase data
        firebaseState.parking.slots = slots;
        firebaseConnected = true;

        // Update available count if this property exists
        firebaseState.parking.availableCount =
          Number(data.availableCount ?? availableCount);

        if (sourceLabel) {
          sourceLabel.textContent = "Firebase RTDB Connected - Live ESP32 Data";
        }

        // Disable demo simulation
        const simBtn = document.getElementById("sim-toggle-btn");

        if (simBtn) {
          simBtn.disabled = true;
          simBtn.textContent = "Live ESP32 Data Active";
        }

        const resetBtn = document.getElementById("reset-slots-btn");

        if (resetBtn) {
          resetBtn.disabled = true;
        }

        // Refresh dashboard
        refreshAllViews();

        console.log("Live Firebase data:", data);
        console.log("Updated website slots:", slots);
        console.log("Available slots:", availableCount);
      },

      (error) => {
        firebaseConnected = false;
        console.error("Firebase read error:", error);

        if (sourceLabel) {
          sourceLabel.textContent = "Firebase Read Failed";
        }
      }
    );

  } catch (error) {
    firebaseConnected = false;
    console.error("Firebase connection error:", error);

    if (sourceLabel) {
      sourceLabel.textContent = "Firebase Connection Failed";
    }
  }
}
