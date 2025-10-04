import React, { useState, useEffect } from "react";
import axios from "axios";
import { useLocation, useNavigate } from "react-router-dom";

// Regular Expression for Password Validation 
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/; 

export default function ResetPassword() {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [token, setToken] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();

  // 1. Extract the token from the URL on load
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const urlToken = params.get("token");
    
    if (urlToken) {
      setToken(urlToken);
      setMessage("Enter your new password.");
    } else {
      setMessage("❌ Invalid or missing password reset token in the URL.");
    }
  }, [location]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("Processing password reset...");

    if (!token) {
      setMessage("❌ Missing token. Please check the link from your email.");
      return;
    }
    
    // 1. Validation (rest of logic remains the same)
    if (newPassword !== confirmPassword) {
      setMessage("❌ Passwords do not match.");
      return;
    }
    if (!PASSWORD_REGEX.test(newPassword)) {
        setMessage("❌ Password must be at least 8 characters long and contain at least one letter and one number.");
        return;
    }

    try {
      // 3. Call the new backend endpoint
      const res = await axios.post(
        "http://localhost:8000/reset-password",
        {
          token: token,
          new_password: newPassword,
        }
      );

      setMessage("✅ " + res.data.message + " Redirecting to login...");

      // 4. Redirect to login page on success
      setTimeout(() => {
        navigate("/login"); 
      }, 3000);

    } catch (err) {
      const errorMessage = err.response?.data?.detail 
        ? err.response.data.detail
        : "An unknown error occurred.";
      setMessage("❌ Reset failed: " + errorMessage);
    }
  };

  return (
    <div className="card">
      <h2>Reset Password</h2>
      <form onSubmit={handleSubmit}>
        <input
          name="newPassword"
          type="password"
          placeholder="New Password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
        />
        <input
          name="confirmPassword"
          type="password"
          placeholder="Confirm New Password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />
        <button type="submit" className="btn">Reset Password</button>
      </form>
      <p className="message" style={{textAlign: 'center'}}>{message}</p>
    </div>
  );
}