// frontend/src/botSDK.js
import { v4 as uuidv4 } from "uuid";

let sessionId = null;
let behaviorData = {
  session_id: "",
  mouse_moves: [],
  clicks: 0,
  key_presses: 0,
  scroll_events: 0,
};

// Variables for more advanced features
let mouseEntropy = 0;
let mouseVelocityVar = 0;
let typingJitter = 0;
let idleTimeStart = Date.now();
let lastKeyPressTime = Date.now();
let keyPressTimestamps = [];

//  Initialize bot SDK
export function initBotSDK() {
  if (!sessionId) {
    sessionId = uuidv4();
    behaviorData.session_id = sessionId;
    setupListeners();
    setInterval(sendAggregate, 5000); // send every 5s
    localStorage.setItem("sessionId", sessionId);
  }
  return sessionId;
}

// Track user behavior
function setupListeners() {
  document.addEventListener("mousemove", (e) => {
    behaviorData.mouse_moves.push({ x: e.clientX, y: e.clientY });
  });

  document.addEventListener("click", () => {
    behaviorData.clicks += 1;
  });

  document.addEventListener("keydown", () => {
    const currentTime = Date.now();
    if (lastKeyPressTime) {
      keyPressTimestamps.push(currentTime - lastKeyPressTime);
    }
    lastKeyPressTime = currentTime;
    behaviorData.key_presses += 1;
    idleTimeStart = Date.now();
  });

  document.addEventListener("scroll", () => {
    behaviorData.scroll_events += 1;
    idleTimeStart = Date.now();
  });
}

// Calculate features from raw data
function calculateFeatures() {
  // Mouse Entropy
  const mouseMovements = behaviorData.mouse_moves;
  if (mouseMovements.length > 1) {
    const positions = mouseMovements.map(m => `${m.x},${m.y}`);
    const counts = {};
    positions.forEach(p => counts[p] = (counts[p] || 0) + 1);
    const total = positions.length;
    mouseEntropy = -Object.values(counts).reduce((acc, count) => {
      const p = count / total;
      return acc + p * Math.log2(p);
    }, 0);
  }

  // Mouse Velocity Variance
  if (mouseMovements.length > 2) {
    const velocities = [];
    for (let i = 1; i < mouseMovements.length; i++) {
      const dx = mouseMovements[i].x - mouseMovements[i - 1].x;
      const dy = mouseMovements[i].y - mouseMovements[i - 1].y;
      velocities.push(Math.sqrt(dx * dx + dy * dy));
    }
    const mean = velocities.reduce((a, b) => a + b, 0) / velocities.length;
    mouseVelocityVar = velocities.reduce((a, b) => a + (b - mean) ** 2, 0) / velocities.length;
  }
  
  // Typing Jitter
  if (keyPressTimestamps.length > 1) {
    const mean = keyPressTimestamps.reduce((a, b) => a + b, 0) / keyPressTimestamps.length;
    typingJitter = Math.sqrt(keyPressTimestamps.reduce((a, b) => a + (b - mean) ** 2, 0) / keyPressTimestamps.length);
  }

  // Idle Time Mean
  const idleMean = (Date.now() - idleTimeStart) / 1000;

  // Final features object
  const features = {
    webdriver: navigator.webdriver ? 1 : 0,
    plugins: navigator.plugins.length,
    mouse_entropy: mouseEntropy,
    mouse_velocity_var: mouseVelocityVar,
    typing_jitter: typingJitter,
    clicks: behaviorData.clicks,
    scrolls: behaviorData.scroll_events,
    touches: 'ontouchstart' in window ? 1 : 0,
    idle_mean: idleMean,
    api_key_valid: 1, // Example feature
  };

  return features;
}

//  Send data to backend
async function sendAggregate() {
  const features = calculateFeatures();
  const dataToSend = {
    session_id: behaviorData.session_id,
    ...features,
  };

  try {
    const response = await fetch("http://localhost:8000/collect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dataToSend),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Server error: ${errText}`);
    }
    console.log("✅ Data sent successfully:", await response.json());
  } catch (error) {
    console.error("❌ Failed to send data:", error);
  }
}

// This function will store the features in localStorage
export function storeHumanFeatures() {
    const features = calculateFeatures();
    localStorage.setItem("humanFeatures", JSON.stringify(features));
}