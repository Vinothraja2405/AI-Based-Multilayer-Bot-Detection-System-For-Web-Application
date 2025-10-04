import React from 'react';
import { useNavigate } from 'react-router-dom';

export default function Home() {
    const navigate = useNavigate();

    return (
        <div className="welcome-page">
            <h1>Welcome to the Bot Management System</h1>
            <p>Please log in or register to get started.</p>
            
            <div className="btn-group">
                <button className="btn" onClick={() => navigate("/register")}>
                    Register
                </button>
                <button className="btn" onClick={() => navigate("/login")}>
                    Login
                </button>
            </div>
        </div>
    );
}
