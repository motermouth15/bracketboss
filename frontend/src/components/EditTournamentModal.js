import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './EditTournamentModal.css';

const API_URL = '/api';

const formatForDateTimeLocal = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return '';

    // Adjust for timezone offset to display the correct local time
    const timezoneOffset = date.getTimezoneOffset() * 60000;
    const localDate = new Date(date.getTime() - timezoneOffset);
    
    return localDate.toISOString().slice(0, 16);
};

const EditTournamentModal = ({ tournament, onClose, onUpdateSuccess, onDelete }) => {
    const [formData, setFormData] = useState({ ...tournament });
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        setFormData({
            ...tournament,
            starts_at: formatForDateTimeLocal(tournament.starts_at),
            enrollment_ends_at: formatForDateTimeLocal(tournament.enrollment_ends_at),
        });
    }, [tournament]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        // Handle empty string for optional number fields
        const val = (name === 'max_participants' && value === '') ? null : value;
        setFormData(prev => ({ ...prev, [name]: val }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');
        try {
            // Create a new object for submission to avoid mutating state
            const submissionData = {
                ...formData,
                // Convert local datetime string back to a full ISO string (UTC) for the server
                starts_at: new Date(formData.starts_at).toISOString(),
                // Handle optional enrollment date
                enrollment_ends_at: formData.enrollment_ends_at
                    ? new Date(formData.enrollment_ends_at).toISOString()
                    : null,
            };
            const { data: updatedTournament } = await axios.put(`${API_URL}/tournaments/${tournament.id}`, submissionData);
            onUpdateSuccess(updatedTournament);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to update tournament.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleDelete = () => {
        if (window.confirm('Are you sure you want to permanently delete this tournament? This action cannot be undone and will remove all associated matches and leaderboard data.')) {
            onDelete();
        }
    };

    return (
        <div className="modal-overlay">
            <div className="modal-content">
                <h2>Edit Tournament</h2>
                {error && <p className="message message-error">{error}</p>}
                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label>Name</label>
                        <input type="text" name="name" value={formData.name} onChange={handleChange} required />
                    </div>
                    <div className="form-group">
                        <label>Game</label>
                        <input type="text" name="game" value={formData.game} onChange={handleChange} required />
                    </div>
                    <div className="form-group">
                        <label>Max Participants</label>
                        <input type="number" name="max_participants" value={formData.max_participants || ''} onChange={handleChange} placeholder="Leave blank for unlimited" />
                    </div>
                    <div className="form-group">
                        <label>Tournament Starts At</label>
                        <input type="datetime-local" name="starts_at" value={formData.starts_at || ''} onChange={handleChange} required />
                    </div>
                    <div className="form-group">
                        <label>Enrollment Ends At (Optional)</label>
                        <input type="datetime-local" name="enrollment_ends_at" value={formData.enrollment_ends_at || ''} onChange={handleChange} />
                    </div>
                    <div className="form-group">
                        <label>Match Time (minutes)</label>
                        <input type="number" name="match_time_minutes" value={formData.match_time_minutes} onChange={handleChange} required />
                    </div>
                    <div className="form-group">
                        <label>Cool Off (minutes)</label>
                        <input type="number" name="cool_off_minutes" value={formData.cool_off_minutes} onChange={handleChange} required />
                    </div>
                    <div className="modal-actions">
                        <button type="button" className="button-danger" onClick={handleDelete} disabled={isLoading}>Delete Tournament</button>
                        <div className="modal-actions-right">
                            <button type="button" className="button-secondary" onClick={onClose} disabled={isLoading}>Cancel</button>
                            <button type="submit" className="button-primary" disabled={isLoading}>{isLoading ? 'Saving...' : 'Save Changes'}</button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default EditTournamentModal;
