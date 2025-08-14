import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './SetPasswordModal.css'; // We will create this file next

const API_URL = '/api';

const SetPasswordModal = ({ user, onClose, onPasswordSet }) => {
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    // Focus the input field when the modal opens
    useEffect(() => {
        const input = document.getElementById('adminPassword');
        if (input) {
            input.focus();
        }
    }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (password.length < 8) {
            setError("Password must be at least 8 characters long.");
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            // API call to set the user's password and promote them
            await axios.put(`${API_URL}/users/${user.id}/set-password`, { password });
            // Call the success handler passed from UserManagement.js
            onPasswordSet(user.id);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to set password.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <button className="close-button" onClick={onClose}>&times;</button>
                <h2>Set Password for {user.name}</h2>
                <p>You are promoting {user.name} to an administrator. Please set a secure initial password.</p>
                {error && <p className="message message-error">{error}</p>}
                <form onSubmit={handleSubmit} className="set-password-form">
                    <div className="form-group">
                        <label htmlFor="adminPassword">New Password</label>
                        <input type="password" id="adminPassword" value={password} onChange={e => setPassword(e.target.value)} required />
                    </div>
                    <div className="form-actions">
                        <button type="submit" className="button-primary" disabled={isLoading}>
                            {isLoading ? 'Saving...' : 'Set Password & Promote'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default SetPasswordModal;