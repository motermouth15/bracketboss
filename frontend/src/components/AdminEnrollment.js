import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import './AdminEnrollment.css';

const API_URL = '/api';

const AdminEnrollment = ({ tournamentId, onEnrollmentSuccess }) => {
    const [eligibleUsers, setEligibleUsers] = useState([]);
    const [selectedUserId, setSelectedUserId] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchEligibleUsers = useCallback(async () => {
        setIsLoading(true);
        setError('');
        try {
            const { data } = await axios.get(`${API_URL}/tournaments/${tournamentId}/eligible-users`);
            setEligibleUsers(data);
            if (data && data.length > 0) {
                setSelectedUserId(data[0].id); // Pre-select the first user
            } else {
                setSelectedUserId(''); // Ensure no user is selected if the list is empty
            }
        } catch (err) {
            setError('Could not load users to enroll.');
            console.error(err);
        }
        setIsLoading(false);
    }, [tournamentId]);

    useEffect(() => {
        fetchEligibleUsers();
    }, [fetchEligibleUsers]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!selectedUserId) {
            setError('Please select a user to enroll.');
            return;
        }
        setIsLoading(true);
        setError('');
        try {
            const { data: newParticipantList } = await axios.post(`${API_URL}/tournaments/${tournamentId}/admin-enroll`, { userId: selectedUserId });
            onEnrollmentSuccess(newParticipantList);
            // After successful enrollment, refresh the list of eligible users
            fetchEligibleUsers();
        } catch (err)
        {
            setError(err.response?.data?.message || 'Failed to enroll user.');
        }
        setIsLoading(false);
    };

    if (isLoading && eligibleUsers.length === 0) return <div className="admin-enrollment-section"><p>Loading users...</p></div>;
    if (eligibleUsers.length === 0) return <div className="admin-enrollment-section"><p>All active users are enrolled.</p></div>;

    return (
        <div className="admin-enrollment-section">
            <h3>Enroll a Participant</h3>
            {error && <p className="message-error">{error}</p>}
            <form onSubmit={handleSubmit} className="admin-enroll-form">
                <div className="select-wrapper">
                    <select value={selectedUserId} onChange={e => setSelectedUserId(e.target.value)} disabled={isLoading}>
                        {eligibleUsers.map(user => <option key={user.id} value={user.id}>{user.name} ({user.username})</option>)}
                    </select>
                </div>
                <button type="submit" disabled={isLoading || !selectedUserId}>{isLoading ? 'Enrolling...' : 'Enroll User'}</button>
            </form>
        </div>
    );
};

export default AdminEnrollment;
