import React, { useState } from 'react';
import axios from 'axios';

const API_URL = '/api';

const CreateTournamentModal = ({ onClose, onTournamentCreated }) => {
    const [name, setName] = useState('');
    const [game, setGame] = useState('');
    const [startsAt, setStartsAt] = useState('');
    const [enrollmentEndsAt, setEnrollmentEndsAt] = useState('');
    const [matchTime, setMatchTime] = useState(15);
    const [coolOff, setCoolOff] = useState(5);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');

        try {
            const tournamentData = {
                name,
                game,
                starts_at: startsAt,
                enrollment_ends_at: enrollmentEndsAt || null,
                match_time_minutes: matchTime,
                cool_off_minutes: coolOff,
            };
            const { data } = await axios.post(`${API_URL}/tournaments`, tournamentData);
            onTournamentCreated(data);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to create tournament.');
            setIsLoading(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <button className="close-button" onClick={onClose}>&times;</button>
                <h2>Create New Tournament</h2>
                {error && <p className="message">{error}</p>}
                <form onSubmit={handleSubmit} className="tournament-form">
                    <div className="form-group">
                        <label htmlFor="name">Tournament Name</label>
                        <input type="text" id="name" value={name} onChange={e => setName(e.target.value)} required />
                    </div>
                    <div className="form-group">
                        <label htmlFor="game">Game</label>
                        <input type="text" id="game" value={game} onChange={e => setGame(e.target.value)} required />
                    </div>
                    <div className="form-group">
                        <label htmlFor="startsAt">Starts At</label>
                        <input type="datetime-local" id="startsAt" value={startsAt} onChange={e => setStartsAt(e.target.value)} required />
                    </div>
                    <div className="form-group">
                        <label htmlFor="enrollmentEndsAt">Enrollment Ends At (Optional)</label>
                        <input type="datetime-local" id="enrollmentEndsAt" value={enrollmentEndsAt} onChange={e => setEnrollmentEndsAt(e.target.value)} />
                    </div>
                    <div className="form-group">
                        <label htmlFor="matchTime">Match Time (minutes)</label>
                        <input type="number" id="matchTime" value={matchTime} onChange={e => setMatchTime(e.target.value)} min="1" required />
                    </div>
                    <div className="form-group">
                        <label htmlFor="coolOff">Cool-off Time (minutes)</label>
                        <input type="number" id="coolOff" value={coolOff} onChange={e => setCoolOff(e.target.value)} min="0" required />
                    </div>
                    <button type="submit" disabled={isLoading}>
                        {isLoading ? 'Creating...' : 'Create Tournament'}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default CreateTournamentModal;