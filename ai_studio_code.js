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
          if (sourceLabel) {
            sourceLabel.textContent = "Waiting for ESP32 Data";
          }
          return;
        }

        const slots = {};

        for (let i = 1; i <= 4; i++) {
          const key = `slot${i}`;

          // Supports both flat and nested Firebase formats.
          const rawStatus =
            data[key] ?? data.slots?.[key];

          let occupied = false;

          if (typeof rawStatus === "string") {
            occupied =
              rawStatus.trim().toUpperCase() === "OCCUPIED";
          } else if (typeof rawStatus === "boolean") {
            occupied = rawStatus;
          } else if (
            rawStatus &&
            typeof rawStatus === "object"
          ) {
            occupied = rawStatus.occupied === true;
          }

          slots[key] = { occupied };
        }

        // Replace all four statuses instead of keeping old values.
        firebaseState.parking.slots = slots;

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

        console.log("Live Firebase data:", data);
        console.log("Website parking slots:", slots);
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
