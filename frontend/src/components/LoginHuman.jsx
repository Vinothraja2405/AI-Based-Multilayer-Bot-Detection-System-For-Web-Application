import React, { useState } from "react";
import axios from "axios";
import { initBotSDK } from "../botSDK";
import { useNavigate } from "react-router-dom";

// Regular Expressions for Validation
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/; 

export default function LoginHuman() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isLoginView, setIsLoginView] = useState(true); 
  const [resetEmail, setResetEmail] = useState(""); 
  const navigate = useNavigate();

  // ... (submit and handleForgotPassword functions remain the same)
  const submit = async (e) => {
    e.preventDefault();
    setMessage("Logging in...");

    // 1. Emptiness Check
    if (!email || !password) {
        setMessage("❌ All fields must be filled.");
        return;
    }
    
    // 2. Validation Checks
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
      setMessage("❌ Human features not found. Please refresh and try again.");
      return;
    }

    try {
      const res = await axios.post(
        "http://localhost:8000/login/human",
        {
          email: email,
          password: password,
          session_id: sessionId,
          ...humanFeatures,
        }
      );

      const token = res.data.token;
      if (!token) {
        throw new Error("❌ No token returned from backend!");
      }

      localStorage.setItem("humanToken", token);
      setMessage("✅ Login successful! Redirecting to your dashboard.");

      setTimeout(() => {
        navigate("/dashboard");
      }, 1000);
    } catch (err) {
      const errorMessage = err.response?.data?.detail
        ? typeof err.response.data.detail === "string"
          ? err.response.data.detail
          : JSON.stringify(err.response.data.detail)
        : err.message;

      setMessage("❌ " + errorMessage);
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setMessage("Sending password reset link...");

    if (!resetEmail || !EMAIL_REGEX.test(resetEmail)) {
      setMessage("❌ Please enter a valid email address.");
      return;
    }

    try {
      await axios.post("http://localhost:8000/forgot-password", {
        email: resetEmail,
      });

      setMessage("✅ Password reset link sent to your email (if registered).");
      setResetEmail(""); 
      setTimeout(() => {
        setIsLoginView(true); 
        setMessage("");
      }, 3000);

    } catch (err) {
      const errorMessage = err.response?.data?.detail
        ? typeof err.response.data.detail === "string"
          ? err.response.data.detail
          : JSON.stringify(err.response.data.detail)
        : err.message;

      setMessage("❌ Error sending reset link. Please check the email and try again.");
    }
  };
  // ... (submit and handleForgotPassword functions remain the same)


  return (
    <div className="card">
      <h2>Human Login</h2>
      
      {isLoginView ? (
        // --- Login Form ---
        <form onSubmit={submit}>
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
          <button type="submit" className="btn">Login</button>
          
          {/* CHANGED from <button> to a <p> element with .link-btn class
              This makes it behave like an inline link. 
          */}
          <p
            className="link-btn"
            style={{ textAlign: 'right', marginTop: '10px' }}
            onClick={() => {
              setIsLoginView(false);
              setMessage("");
              setResetEmail(email); 
            }}
          >
            Forgot Password?
          </p>
        </form>
      ) : (
        // --- Forgot Password Form ---
        <form onSubmit={handleForgotPassword}>
          <h3>Reset Password</h3>
          <input
            name="resetEmail"
            type="email"
            placeholder="Enter your email"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
            required
          />
          <button type="submit" className="btn">Send Reset Link</button>
          
          {/* Back to Login link is also changed to <p> for consistency */}
          <p 
            className="link-btn" 
            style={{ textAlign: 'center', marginTop: '10px' }}
            onClick={() => {
              setIsLoginView(true);
              setMessage("");
              setResetEmail("");
            }}
          >
            Back to Login
          </p>
        </form>
      )}
      
      {message && <p className="message" style={{textAlign: 'center'}}>{message}</p>}
    </div>
  );
}