
async function connectFirebaseRealtimeDatabase() {
  const sourceLabel = document.getElementById("data-source-label");

  try {
    if (sourceLabel) {
      sourceLabel.textContent = "Connecting to Firebase...";
    }

    // Sign in anonymously
    await signInAnonymously(auth);

    // Connect to ESP32 data at /parking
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

        // Read the four parking slots
        for (let i = 1; i <= 4; i++) {
          const key = `slot${i}`;

          const rawStatus =
            data[key] ?? data.slots?.[key];

          let occupied = null;

          if (typeof rawStatus === "string") {
            const status = rawStatus.trim().toUpperCase();

            if (status === "OCCUPIED") {
              occupied = true;
            } else if (status === "AVAILABLE") {
              occupied = false;
            }

          } else if (typeof rawStatus === "boolean") {
            occupied = rawStatus;

          } else if (
            rawStatus &&
            typeof rawStatus === "object" &&
            typeof rawStatus.occupied === "boolean"
          ) {
            occupied = rawStatus.occupied;
          }

          if (occupied === false) {
            availableCount++;
          }

          slots[key] = {
            occupied,
            distanceCm: Number(
              data[`distance${i}Cm`] ??
              data.slots?.[key]?.distanceCm ??
              0
            )
          };
        }

        // Update website with Firebase data
        firebaseState.parking.slots = slots;
        firebaseConnected = true;

        firebaseState.parking.availableCount =
          Number(data.availableCount ?? availableCount);

        if (sourceLabel) {
          sourceLabel.textContent =
            "Firebase RTDB Connected - Live ESP32 Data";
        }

        // Disable simulation button
        const simBtn =
          document.getElementById("sim-toggle-btn");

        if (simBtn) {
          simBtn.disabled = true;
          simBtn.textContent = "Live ESP32 Data Active";
        }

        // Disable reset button
        const resetBtn =
          document.getElementById("reset-slots-btn");

        if (resetBtn) {
          resetBtn.disabled = true;
        }

        // Refresh dashboard
        refreshAllViews();

        console.log("Live Firebase data:", data);
        console.log("Website parking slots:", slots);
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
