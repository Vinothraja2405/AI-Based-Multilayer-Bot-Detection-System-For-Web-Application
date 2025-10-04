import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

export default function Dashboard() {
    const [bots, setBots] = useState([]);
    const [botName, setBotName] = useState("");
    const [message, setMessage] = useState('');
    const [detectionSummary, setDetectionSummary] = useState([]); // <--- NEW STATE
    const navigate = useNavigate();

    // Helper to map labels to colors based on App.css
    const getLabelColor = (label) => {
        switch (label) {
            case 'Human':
                return '#4ade80'; // Green
            case 'Trusted Bot':
                return '#fbbf24'; // Orange/Amber
            case 'Malicious Bot':
            case 'Invalid Token':
                return '#f87171'; // Red
            default:
                return '#94a3b8'; // Default grey
        }
    };
    
    // Fetch detection summary data
    const fetchDetectionSummary = async (humanToken) => {
        try {
            const res = await axios.get('http://localhost:8000/detection-summary', {
                headers: {
                    Authorization: `Bearer ${humanToken}`
                }
            });
            // The API returns an array of objects like [{label: "Human", count: 5231}]
            setDetectionSummary(res.data); 
        } catch (err) {
            console.error("Failed to load detection summary:", err);
            // Non-critical fetch, so only log error
        }
    };
    
    // Combined fetch for bots and summary
    const fetchBots = async () => {
        const humanToken = localStorage.getItem('humanToken');
        if (!humanToken) {
            navigate('/login');
            return;
        }

        try {
            const res = await axios.get('http://localhost:8000/my-bots', {
                headers: {
                    Authorization: `Bearer ${humanToken}`
                }
            });
            setBots(res.data.bots);
            // Fetch the summary immediately after successful bot list retrieval
            fetchDetectionSummary(humanToken);
        } catch (err) {
            setMessage('Failed to load dashboard data. Please log in again.');
            localStorage.removeItem('humanToken');
            navigate('/login');
        }
    };

    useEffect(() => {
        fetchBots();
    }, [navigate]);

    const registerBot = async (e) => {
        e.preventDefault();
        setMessage("");
        const humanToken = localStorage.getItem('humanToken');

        if (!botName.trim()) {
            setMessage("❌ Please enter a bot name.");
            return;
        }

        try {
            const res = await axios.post(
                "http://localhost:8000/register/bot",
                { bot_name: botName },
                { headers: { Authorization: `Bearer ${humanToken}` } }
            );
            setMessage(`✅ Bot '${res.data.bot_name}' registered! Token: ${res.data.bot_token}`);
            setBotName(""); 
            fetchBots(); // Refresh the bot list and summary
        } catch (err) {
            const errorMessage = err.response?.data?.detail
                ? typeof err.response.data.detail === "string"
                    ? err.response.data.detail
                    : JSON.stringify(err.response.data.detail)
                : err.message;
            setMessage("❌ Bot registration failed: " + errorMessage);
        }
    };

    const deleteBot = async (botId) => {
        if (!window.confirm("Are you sure you want to delete this bot? This action cannot be undone.")) {
            return;
        }

        const humanToken = localStorage.getItem('humanToken');
        try {
            await axios.delete(`http://localhost:8000/delete/bot/${botId}`, {
                headers: { Authorization: `Bearer ${humanToken}` }
            });
            setMessage("✅ Bot deleted successfully.");
            fetchBots(); // Refresh the list and summary
        } catch (err) {
            setMessage("❌ Failed to delete bot.");
        }
    };

    return (
        <div className="dashboard-container">
            <h2>Your Dashboard</h2>
            {message && <p className="message" style={{textAlign: 'center'}}>{message}</p>}

            <div className="dashboard-grid">
                
                {/* --- Detection Summary (Now Dynamic) --- */}
                <div className="card full-width">
                    <h3>Detection Summary (Last 24 Hours)</h3>
                    <div className="chart-container">
                        <p style={{marginBottom: '10px'}}>Summary breakdown:</p>
                        <div className="chart-placeholder-box">
                            {detectionSummary.length > 0 ? (
                                detectionSummary.map((item, index) => (
                                    <div className="chart-detail-item" key={index}>
                                        <span>
                                            {/* Add Emojis based on label */}
                                            {item.label === 'Human' && '🟢 '}
                                            {item.label === 'Trusted Bot' && '🟠 '}
                                            {item.label === 'Malicious Bot' && '🔴 '}
                                            {item.label === 'Invalid Token' && '❌ '}
                                            {item.label}
                                        </span>
                                        {/* Apply color from helper function */}
                                        <span style={{ color: getLabelColor(item.label), fontWeight: 'bold' }}>
                                            {item.count.toLocaleString()}
                                        </span>
                                    </div>
                                ))
                            ) : (
                                <p style={{textAlign: 'center', color: '#94a3b8'}}>Loading summary or no data available...</p>
                            )}
                        </div>
                    </div>
                </div>
                {/* ------------------------------------- */}
                
                <div className="card">
                    <h3>Register a New Bot</h3>
                    <form onSubmit={registerBot}>
                        <input
                            type="text"
                            placeholder="Enter Bot Name"
                            value={botName}
                            onChange={(e) => setBotName(e.target.value)}
                            required
                            style={{ marginBottom: '1rem' }} 
                        />
                        <button type="submit" className="btn">Register Bot</button>
                    </form>
                </div>

                <div className="card">
                    <h3>Your Registered Bots</h3>
                    {bots.length === 0 ? (
                        <p>You have no registered bots yet.</p>
                    ) : (
                        <div className="bot-list">
                            {bots.map(bot => (
                                <div key={bot._id} className="bot-item">
                                    <h4>{bot.bot_name}</h4>
                                    <p><strong>ID:</strong> {bot._id}</p>
                                    <p><strong>Token:</strong> <span className="selectable-token" style={{padding: '0.1rem 0.5rem', display: 'inline-block', fontSize: '0.85rem'}}>{bot.bot_token}</span></p>
                                    <div className="bot-actions">
                                        <button onClick={() => navigate(`/renew-token/${bot._id}`)} className="btn">Renew Token</button>
                                        <button onClick={() => deleteBot(bot._id)} className="btn delete-btn">Delete Bot</button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}