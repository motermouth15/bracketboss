import React, { useState } from 'react';
import axios from 'axios';
import './ChangePasswordModal.css';

const API_URL = '/api';

const ChangePasswordModal = ({ user, onClose }) => {
    const [oldPassword, setOldPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (newPassword !== confirmPassword) {
            setError("New passwords do not match.");
            return;
        }
        if (newPassword.length < 8) {
            setError("Password must be at least 8 characters long.");
            return;
        }

        setIsLoading(true);
        setError('');
        setSuccess('');

        try {
            const payload = { new_password: newPassword };
            // The backend should only require old_password if one is already set.
            if (user.has_password) {
                payload.old_password = oldPassword;
            }
            
            await axios.put(`${API_URL}/me/password`, payload);
            
            setSuccess('Password updated successfully! You can now close this window.');
            // Clear fields after success
            setOldPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to update password.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <button className="close-button" onClick={onClose}>&times;</button>
                <h2>{user.has_password ? 'Change' : 'Set'} Password</h2>
                {error && <p className="message message-error">{error}</p>}
                {success && <p className="message message-success">{success}</p>}
                <form onSubmit={handleSubmit} className="change-password-form">
                    {user.has_password && (
                        <div className="form-group">
                            <label htmlFor="oldPassword">Old Password</label>
                            <input type="password" id="oldPassword" value={oldPassword} onChange={e => setOldPassword(e.target.value)} required />
                        </div>
                    )}
                    <div className="form-group">
                        <label htmlFor="newPassword">New Password</label>
                        <input type="password" id="newPassword" value={newPassword} onChange={e => setNewPassword(e.target.value)} required />
                    </div>
                    <div className="form-group">
                        <label htmlFor="confirmPassword">Confirm New Password</label>
                        <input type="password" id="confirmPassword" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required />
                    </div>
                    <div className="form-actions">
                        <button type="submit" className="button-primary" disabled={isLoading || success}>
                            {isLoading ? 'Saving...' : 'Save Password'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ChangePasswordModal;

