import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './RenameUserModal.css';

const API_URL = '/api';

const RenameUserModal = ({ user, departments, onClose, onUserRenamed }) => {
    const [newName, setNewName] = useState(user.name);
    const [newDepartment, setNewDepartment] = useState(user.department || '');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    // Focus and select the input field when the modal opens for better UX
    useEffect(() => {
        const input = document.getElementById('newUserName');
        if (input) {
            input.focus();
            input.select();
        }
    }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!newName.trim() || !newDepartment) {
            setError("Name and department are required.");
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            // Send both name and department in the request body
            const response = await axios.put(`${API_URL}/users/${user.id}`, {
                name: newName.trim(),
                department: newDepartment
            });
            onUserRenamed(response.data); // The backend returns the full updated user
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to update user.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <button className="close-button" onClick={onClose}>&times;</button>
                <h2>Edit User: {user.name}</h2>
                {error && <p className="message message-error">{error}</p>}
                <form onSubmit={handleSubmit} className="rename-user-form">
                    <div className="form-group">
                        <label htmlFor="newUserName">User's Full Name</label>
                        <input
                            type="text"
                            id="newUserName"
                            value={newName}
                            onChange={e => setNewName(e.target.value)}
                            required
                        />
                    </div>
                    <div className="form-group">
                        <label htmlFor="userDepartment">Department</label>
                        <select
                            id="userDepartment"
                            value={newDepartment}
                            onChange={e => setNewDepartment(e.target.value)}
                            required
                        >
                            <option value="" disabled>Select a department</option>
                            {departments.map(dept => (
                                <option key={dept.id} value={dept.name}>{dept.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="form-actions">
                        <button type="submit" className="button-primary" disabled={isLoading}>
                            {isLoading ? 'Saving...' : 'Save Changes'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default RenameUserModal;
