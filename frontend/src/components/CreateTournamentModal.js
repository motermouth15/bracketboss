import React, { useState } from 'react';
import axios from 'axios';
import './CreateTournamentModal.css';

const API_URL = '/api';

const CreateTournamentModal = ({ onClose, onTournamentCreated }) => {
    const [name, setName] = useState('');
    const [game, setGame] = useState('');
    const [startsAt, setStartsAt] = useState('');
    const [maxParticipants, setMaxParticipants] = useState('');
    const [matchTime, setMatchTime] = useState('15');
    const [coolOffTime, setCoolOffTime] = useState('5');
    const [enrollment, setEnrollment] = useState('Open');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');

        try {
            const { data: newTournament } = await axios.post(`${API_URL}/tournaments`, {
                name,
                game,
                starts_at: startsAt,
                max_participants: maxParticipants ? parseInt(maxParticipants, 10) : null,
                match_time_minutes: matchTime ? parseInt(matchTime, 10) : 15,
                cool_off_minutes: coolOffTime ? parseInt(coolOffTime, 10) : 5,
                enrollment,
            });
            onTournamentCreated(newTournament);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to create tournament.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <button className="close-button" onClick={onClose}>&times;</button>
                <h2>Create New Tournament</h2>
                {error && <p className="message message-error">{error}</p>}
                <form onSubmit={handleSubmit} className="create-tournament-form">
                    <div className="form-group">
                        <label htmlFor="name">Tournament Name</label>
                        <input type="text" id="name" value={name} onChange={e => setName(e.target.value)} required />
                    </div>
                    <div className="form-group">
                        <label htmlFor="game">Game</label>
                        <input type="text" id="game" value={game} onChange={e => setGame(e.target.value)} required />
                    </div>
                    <div className="form-group">
                        <label htmlFor="startsAt">Start Date</label>
                        <input type="datetime-local" id="startsAt" value={startsAt} onChange={e => setStartsAt(e.target.value)} required />
                    </div>
                    <div className="form-row">
                        <div className="form-group">
                            <label htmlFor="maxParticipants">Max Participants</label>
                            <input type="number" id="maxParticipants" value={maxParticipants} onChange={e => setMaxParticipants(e.target.value)} placeholder="Optional" min="2" />
                        </div>
                        <div className="form-group">
                            <label htmlFor="matchTime">Match Time (min)</label>
                            <input type="number" id="matchTime" value={matchTime} onChange={e => setMatchTime(e.target.value)} required min="1" />
                        </div>
                        <div className="form-group">
                            <label htmlFor="coolOffTime">Cool-down (min)</label>
                            <input type="number" id="coolOffTime" value={coolOffTime} onChange={e => setCoolOffTime(e.target.value)} required min="0" />
                        </div>
                    </div>
                    <div className="form-group">
                        <label htmlFor="enrollment">Initial Enrollment Status</label>
                        <select id="enrollment" value={enrollment} onChange={e => setEnrollment(e.target.value)}>
                            <option value="Open">Open</option>
                            <option value="Closed">Closed</option>
                        </select>
                    </div>
                    <div className="form-actions">
                        <button type="submit" className="button-primary" disabled={isLoading}>
                            {isLoading ? 'Creating...' : 'Create Tournament'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default CreateTournamentModal;