// App.jsx (MODIFIED to show BOTH Login and Dashboard links when logged in)

import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Link } from "react-router-dom";
import LoginHuman from "./components/LoginHuman"; 
import RegisterHuman from "./components/RegisterHuman";
import Dashboard from "./components/Dashboard";
import Home from "./components/Home";
import ResetPassword from './components/ResetPassword';
import RenewBotToken from "./components/RenewBotToken"; 
import DetectionHistory from "./components/DetectionHistory"; 
import { initBotSDK, storeHumanFeatures } from "./botSDK";
import './App.css';

export default function App() {
  // Simple check for authentication status by checking localStorage
  const isUserLoggedIn = !!localStorage.getItem('humanToken');
    
  useEffect(() => {
    initBotSDK();
    storeHumanFeatures();
  }, []);

  return (
    <BrowserRouter>
      <div className="App">
        <header>
          <div className="logo">Bot Detector</div>
          <nav>
            <Link to="/">Home</Link>
            <Link to="/register">Register</Link>
            
            {/* The Login link is now permanent (as requested) */}
            <Link to="/login">Login</Link>

            {/* The Dashboard link is visible ONLY when logged in */}
            {isUserLoggedIn && (
              <Link to="/dashboard">Dashboard</Link>
            )}
            
            <Link to="/detections">Detections</Link> 
          </nav>
        </header>
        <main>
          <div className="page-container">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/register" element={<RegisterHuman />} />
              <Route path="/login" element={<LoginHuman />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/renew-token/:botId" element={<RenewBotToken />} />
              <Route path="/detections" element={<DetectionHistory />} /> 
              <Route path="/reset-password" element={<ResetPassword />} />
            </Routes>
          </div>
        </main>
      </div>
    </BrowserRouter>
  );
}