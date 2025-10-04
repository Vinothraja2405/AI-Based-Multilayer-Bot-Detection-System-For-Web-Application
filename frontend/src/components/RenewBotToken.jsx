import React, { useState } from "react";
import axios from "axios";
import { useParams, useNavigate } from "react-router-dom";

export default function RenewBotToken() {
    const { botId } = useParams();
    const navigate = useNavigate();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [message, setMessage] = useState("");
    const [newBotToken, setNewBotToken] = useState(null);

    const submitRenewal = async (e) => {
        e.preventDefault();
        setMessage("Renewing token...");
        setNewBotToken(null);
        const humanToken = localStorage.getItem('humanToken');

        if (!email.trim() || !password.trim()) {
            setMessage("❌ Please enter your email and password.");
            return;
        }

        try {
            const res = await axios.post(
                "http://localhost:8000/renew/bot_token_with_password",
                { bot_id: botId, email, password },
                { headers: { Authorization: `Bearer ${humanToken}` } }
            );
            
            setMessage("✅ Bot token renewed successfully!");
            setNewBotToken(res.data.new_token);
        } catch (err) {
            const errorMessage = err.response?.data?.detail
                ? typeof err.response.data.detail === "string"
                    ? err.response.data.detail
                    : JSON.stringify(err.response.data.detail)
                : err.message;
            setMessage("❌ Token renewal failed: " + errorMessage);
        }
    };

    return (
        <div className="card">
            <h2>Renew Token for Bot ID: <br/>{botId}</h2>
            <form onSubmit={submitRenewal}>
                <input
                    type="email"
                    placeholder="Your Human Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                />
                <input
                    type="password"
                    placeholder="Your Human Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                />
                <button type="submit" className="btn">Confirm Renewal</button>
            </form>
            <p className="message" style={{textAlign: 'center'}}>{message}</p>
            {newBotToken && (
                <div className="token-box">
                    <h4>New Bot Token:</h4>
                    <p className="selectable-token">{newBotToken}</p> 
                    <p className="info">🚨 Update your bot script with this new token.</p>
                </div>
            )}
            <button onClick={() => navigate("/dashboard")} className="btn" style={{marginTop: '1.5rem'}}>Back to Dashboard</button> 
        </div>
    );
}