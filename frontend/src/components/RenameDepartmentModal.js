import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './RenameUserModal.css'; // We can reuse the same modal styles

const API_URL = '/api';

const RenameDepartmentModal = ({ departmentName, onClose, onDepartmentRenamed }) => {
    const [newName, setNewName] = useState(departmentName);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    // Focus and select the input field when the modal opens for better UX
    useEffect(() => {
        const input = document.getElementById('newDepartmentName');
        if (input) {
            input.focus();
            input.select();
        }
    }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!newName.trim()) {
            setError("Department name cannot be empty.");
            return;
        }
        if (newName.trim() === departmentName) {
            onClose(); // No change, just close the modal
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            // API call to rename the department.
            // A PUT request to /api/departments/{oldName} is a more standard RESTful pattern
            // than sending the old name in the body. The new name is sent in the body.
            const encodedDeptName = encodeURIComponent(departmentName);
            await axios.put(`${API_URL}/departments/${encodedDeptName}`, { name: newName.trim() });
            onDepartmentRenamed();
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to rename department.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <button className="close-button" onClick={onClose}>&times;</button>
                <h2>Rename {departmentName}</h2>
                {error && <p className="message message-error">{error}</p>}
                <form onSubmit={handleSubmit} className="rename-user-form">
                    <div className="form-group">
                        <label htmlFor="newDepartmentName">New Department Name</label>
                        <input type="text" id="newDepartmentName" value={newName} onChange={e => setNewName(e.target.value)} required />
                    </div>
                    <div className="form-actions">
                        <button type="submit" className="button-primary" disabled={isLoading}>{isLoading ? 'Saving...' : 'Rename Department'}</button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default RenameDepartmentModal;