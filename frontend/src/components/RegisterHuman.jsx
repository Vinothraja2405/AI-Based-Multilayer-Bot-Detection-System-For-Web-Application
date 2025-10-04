// frontend/src/components/RegisterHuman.jsx
import React, { useState } from "react";
import axios from "axios";
import { initBotSDK } from "../botSDK";
import { Link } from "react-router-dom";

// Regular Expressions for Validation
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/; 
const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/; 

export default function RegisterHuman() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setMessage("Registering...");
    
    // 1. Emptiness Check
    if (!username || !email || !password) {
        setMessage("❌ All fields must be filled.");
        return;
    }

    // 2. Validation Checks
    if (!USERNAME_REGEX.test(username)) {
        setMessage("❌ Username must be 3-20 characters long and contain only alphanumeric characters and underscores.");
        return;
    }
    
    if (!EMAIL_REGEX.test(email)) {
        setMessage("❌ Please enter a valid email address.");
        return;
    }
    
    if (!PASSWORD_REGEX.test(password)) {
        setMessage("❌ Password must be at least 8 characters long and contain at least one letter and one number.");
        return;
    }

    const sessionId = initBotSDK();
    const humanFeatures = JSON.parse(localStorage.getItem("humanFeatures"));

    if (!humanFeatures) {
      setMessage("❌ Human features not found. Please refresh the page and try again.");
      return;
    }

    try {
      const res = await axios.post("http://localhost:8000/register/human", {
        username: username,
        email: email,
        password: password,
        session_id: sessionId,
        ...humanFeatures,
      });

      setMessage("✅ " + res.data.message + ". You can now proceed to login.");
      setUsername("");
      setEmail("");
      setPassword("");
    } catch (err) {
      const errorMessage = err.response?.data?.detail
        ? typeof err.response.data.detail === "string"
          ? err.response.data.detail
          : JSON.stringify(err.response.data.detail)
        : err.message;
      setMessage("❌ Registration failed: " + errorMessage);
    }
  };

  return (
    <div className="card">
      <h2>Human Registration</h2>
      <form onSubmit={submit}>
        <input
          name="username"
          type="text"
          placeholder="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <input
          name="email"
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          name="password"
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button type="submit" className="btn">Register</button>
      </form>
      
      {/* This is the change: The message element is now only rendered 
        if the 'message' state is not an empty string. 
      */}
      {message && <p className="message" style={{textAlign: 'center'}}>{message}</p>}

      {/* The login button is also conditionally rendered based on a message */}
      {message && (
        <div style={{ textAlign: 'center', marginTop: '1rem' }}>
          <p>Ready to log in?</p>
          <Link to="/login" className="btn">Login Here</Link>
        </div>
      )}
    </div>
  );
}