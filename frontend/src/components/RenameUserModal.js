import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './RenameUserModal.css';

const API_URL = '/api';

const RenameUserModal = ({ user, onClose, onUserRenamed }) => {
    const [newName, setNewName] = useState(user.name);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    // Focus and select the input field when the modal opens for better UX
    useEffect(() => {
        const input = document.getElementById('newUsername');
        if (input) {
            input.focus();
            input.select();
        }
    }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!newName.trim()) {
            setError("Username cannot be empty.");
            return;
        }
        if (newName.trim() === user.name) {
            onClose(); // No change, just close the modal
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            // Assuming a PUT request to the user's endpoint updates the user
            const response = await axios.put(`${API_URL}/users/${user.id}`, { name: newName.trim() });
            onUserRenamed(response.data);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to rename user.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <button className="close-button" onClick={onClose}>&times;</button>
                <h2>Rename {user.name}</h2>
                {error && <p className="message message-error">{error}</p>}
                <form onSubmit={handleSubmit} className="rename-user-form">
                    <div className="form-group">
                        <label htmlFor="newUsername">New Username</label>
                        <input
                            type="text"
                            id="newUsername"
                            value={newName}
                            onChange={e => setNewName(e.target.value)}
                            required
                        />
                    </div>
                    <div className="form-actions">
                        <button type="submit" className="button-primary" disabled={isLoading}>
                            {isLoading ? 'Saving...' : 'Rename User'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default RenameUserModal;

