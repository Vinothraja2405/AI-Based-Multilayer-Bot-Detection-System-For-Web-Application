// frontend/src/components/DetectionHistory.jsx

import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

export default function DetectionHistory() {
    const [detections, setDetections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState('');
    const navigate = useNavigate();

    // Helper function to format (truncate) IDs for cleaner display
    const formatId = (id) => id ? `${id.substring(0, 4)}...${id.substring(id.length - 4)}` : '';
    
    // Helper function for presentation styles (converts "Trusted Bot" to "label-Trusted-Bot")
    const getClassificationClassName = (label) => {
        if (!label) return '';
        // This ensures the class name matches the capitalized labels used in the CSS
        return `label-${label.replace(/\s|-/g, '-')}`; 
    };


    useEffect(() => {
        const fetchDetections = async () => {
            const humanToken = localStorage.getItem('humanToken');
            if (!humanToken) {
                setMessage('Please log in to view detection history.');
                setLoading(false);
                return;
            }

            try {
                // Backend is configured to return last 24 hours of data
                const res = await axios.get('http://localhost:8000/detections', {
                    headers: {
                        Authorization: `Bearer ${humanToken}`
                    }
                });
                setDetections(res.data);
                setLoading(false);
            } catch (err) {
                setMessage('Failed to load detection data. Please log in again.');
                setLoading(false);
                if (err.response && err.response.status === 401) {
                    localStorage.removeItem('humanToken');
                    navigate('/login');
                }
            }
        };

        fetchDetections();
    }, [navigate]);

    return (
        <div className="wide-container"> 
            <div style={{ marginBottom: '1.5rem', textAlign: 'center' }}>
                <h2>Detection History</h2>
            </div>

            {loading && <p className="message" style={{textAlign: 'center'}}>Loading data...</p>}
            {message && <p className="message" style={{textAlign: 'center'}}>{message}</p>}
            
            {!loading && !message && detections.length === 0 && (
                <p className="message" style={{textAlign: 'center'}}>No detection records found in the last 24 hours.</p>
            )}

            {!loading && detections.length > 0 && (
                <div className="card" style={{ maxWidth: 'none', margin: '0 auto' }}>
                    <p style={{marginBottom: '1rem', color: '#94a3b8'}}>Showing detection records</p>
                    
                    <table className="detection-table">
                        <thead>
                            <tr>
                                <th>Time (IST)</th> 
                                <th>Identifier (Bot/Session ID)</th>
                                <th>Classification Result</th>
                                
                            </tr>
                        </thead>
                        <tbody>
                            {detections.map((detection, index) => (
                                <tr key={index}>
                                    <td>
                                        {/* Display time in IST */}
                                        {new Date(detection.timestamp + 'Z').toLocaleTimeString('en-IN', { 
                                            timeZone: 'Asia/Kolkata', 
                                            year: 'numeric', 
                                            month: 'short', 
                                            day: 'numeric', 
                                            hour: '2-digit', 
                                            minute: '2-digit', 
                                            second: '2-digit' 
                                        })}
                                    </td>
                                    <td>
                                        {/* Truncated ID */}
                                        {detection.bot_id 
                                            ? `Bot: ${(detection.bot_id)}` 
                                            : `Session: ${(detection.session_id)}`
                                        }
                                    </td>
                                    <td>
                                        {/* 🎯 THIS SPAN IS THE TARGET. The color will only apply here. */}
                                        <span className={getClassificationClassName(detection.classification_label)}>
                                            {detection.classification_label || '\u00A0'}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}