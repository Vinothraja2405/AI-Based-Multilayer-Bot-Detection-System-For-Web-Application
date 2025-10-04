// frontend/src/components/RegisterBot.jsx (NO CHANGE REQUIRED FROM PREVIOUS STEP)
import React, { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";

// Regular Expression for Bot Name Validation
const BOT_NAME_REGEX = /^[a-zA-Z0-9 -]{3,30}$/; // 3-30 characters, alphanumeric, spaces, and hyphens

export default function RegisterBot() {
  const [botName, setBotName] = useState("");
  const [humanToken, setHumanToken] = useState("");
  const [message, setMessage] = useState("");
  const [newBotDetails, setNewBotDetails] = useState(null);
  const navigate = useNavigate();

  const registerBot = async (e) => {
    e.preventDefault();
    setMessage("");
    setNewBotDetails(null);

    // 1. Emptiness and Basic Check for Human Token
    if (!humanToken.trim()) {
      setMessage("❌ Please paste your human super token.");
      return;
    }

    // 2. Emptiness Check for Bot Name
    if (!botName.trim()) {
      setMessage("❌ Please enter a bot name.");
      return;
    }
    
    // 3. Regex Validation Check for Bot Name
    if (!BOT_NAME_REGEX.test(botName)) {
        setMessage("❌ Bot name must be 3-30 characters long and contain only letters, numbers, spaces, or hyphens (-).");
        return;
    }

    setMessage("Registering bot...");

    try {
      const res = await axios.post(
        "http://localhost:8000/register/bot",
        { bot_name: botName },
        { headers: { Authorization: `Bearer ${humanToken}` } }
      );
      
      setMessage("✅ Bot registered successfully!");
      setNewBotDetails(res.data);
      
      // Store the new bot in localStorage for quick dashboard display
      const storedBots = JSON.parse(localStorage.getItem('registeredBots')) || [];
      storedBots.push(res.data);
      localStorage.setItem('registeredBots', JSON.stringify(storedBots));

    } catch (err) {
      const errorMessage = err.response?.data?.detail
        ? typeof err.response.data.detail === "string"
          ? err.response.data.detail
          : JSON.stringify(err.response.data.detail)
        : err.message;
      setMessage("❌ Bot registration failed: " + errorMessage);
    }
  };

  return (
    <div className="card">
      <h2>Register a New Bot</h2>
      <form onSubmit={registerBot} className="form-container">
        <input
          type="text"
          placeholder="Paste Your Super Token"
          value={humanToken}
          onChange={(e) => setHumanToken(e.target.value)}
          required
        />
        <input
          type="text"
          placeholder="Enter Bot Name"
          value={botName}
          onChange={(e) => setBotName(e.target.value)}
          required
        />
        <button type="submit" className="btn">Register Bot</button>
      </form>
      <p className="message">{message}</p>
      
      {newBotDetails && (
        <div className="token-box">
          <h4>New Bot Token:</h4>
          <p className="selectable-token">{newBotDetails.bot_token}</p>
          <p className="info">Copy this token for your bot script.</p>
          <button onClick={() => navigate("/dashboard")} className="btn">
            Go to Dashboard
          </button>
        </div>
      )}
    </div>
  );
}