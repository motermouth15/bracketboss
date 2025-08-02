import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import MatchCard from './MatchCard';
import TournamentLeaderboard from './TournamentLeaderboard.js';

const API_URL = '/api';

const TournamentDetail = ({ user }) => {
    const { id } = useParams();
    const [tournament, setTournament] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [activeTab, setActiveTab] = useState('bracket');

    const fetchTournament = useCallback(async () => {
        try {
            setLoading(true);
            setError(''); // Clear previous errors on a new fetch
            const { data } = await axios.get(`${API_URL}/tournaments/${id}`);
            setTournament(data);
        } catch (err) {
            setError('Failed to load tournament details.');
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        fetchTournament();
    }, [fetchTournament]);

    // Helper function to show temporary feedback messages
    const showTemporaryMessage = (msg) => {
        setMessage(msg);
        setTimeout(() => setMessage(''), 4000);
    };

    const handleGenerateBracket = async () => {
        if (!window.confirm("Are you sure? This will close enrollment and generate the bracket. This cannot be undone.")) {
            return;
        }
        try {
            // API should return the newly generated matches
            const { data: newMatches } = await axios.post(`${API_URL}/tournaments/${id}/generate-bracket`);
            setTournament(prev => ({ ...prev, matches: newMatches }));
        } catch (err) {
            showTemporaryMessage(err.response?.data?.message || 'Failed to generate bracket.');
        }
    };

    const handleDeclareWinner = async (matchId, winnerId) => {
        try {
            // API should return the full, updated list of matches for the tournament
            const { data: updatedMatches } = await axios.post(`${API_URL}/matches/${matchId}/winner`, { winnerId });
            setTournament(prev => ({ ...prev, matches: updatedMatches }));
        } catch (err) {
            showTemporaryMessage(err.response?.data?.message || 'Failed to declare winner.');
        }
    };

    const handleResetWinner = async (matchId) => {
        if (!window.confirm("Are you sure you want to reset this match? The winner will be cleared.")) {
            return;
        }
        try {
            // API should return the full, updated list of matches for the tournament
            const { data: updatedMatches } = await axios.post(`${API_URL}/matches/${matchId}/reset`);
            setTournament(prev => ({ ...prev, matches: updatedMatches }));
        } catch (err) {
            showTemporaryMessage(err.response?.data?.message || 'Failed to reset match.');
        }
    };


    if (loading) return <div className="message">Loading...</div>;
    if (error) return <div className="message">{error}</div>;
    if (!tournament) return <div className="message">Tournament not found.</div>;

    return (
        <div className="tournament-detail-container">
            <header className="tournament-detail-header">
                <h1>{tournament.name}</h1>
                <h2>{tournament.game}</h2>
            </header>

            {message && <p className="message message-feedback">{message}</p>}

            {user && user.is_admin && tournament.matches.length === 0 && tournament.participants.length >= 2 && (
                <div className="admin-actions">
                    <button onClick={handleGenerateBracket}>Generate Bracket</button>
                </div>
            )}

            <div className="tabs">
                <button className={`tab-button ${activeTab === 'bracket' ? 'active' : ''}`} onClick={() => setActiveTab('bracket')}>Bracket</button>
                <button className={`tab-button ${activeTab === 'leaderboard' ? 'active' : ''}`} onClick={() => setActiveTab('leaderboard')}>Leaderboard</button>
            </div>

            {activeTab === 'bracket' && (
                <div className="tournament-layout">
                    <div className="bracket-section">
                        <h3>Bracket</h3>
                        {(!tournament.matches || tournament.matches.length === 0) && (
                            <p>The bracket has not been generated yet.</p>
                        )}
                        <div className="bracket-view">
                            {Object.entries(
                                tournament.matches.reduce((acc, match) => {
                                    (acc[match.round_number] = acc[match.round_number] || []).push(match);
                                    return acc;
                                }, {})
                            ).map(([roundNumber, matches]) => (
                                <div key={roundNumber} className="round">
                                    <h4 className="round-title">Round {roundNumber}</h4>
                                    {matches.map(match => (
                                        <MatchCard key={match.id} match={match} user={user} onDeclareWinner={handleDeclareWinner} onResetWinner={handleResetWinner} />
                                    ))}
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="sidebar">
                        <div className="participant-list">
                            <h3>Participants ({tournament.participants.length})</h3>
                            <ul>
                                {tournament.participants.map(p => <li key={p.id}>{p.name}</li>)}
                            </ul>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'leaderboard' && (
                <TournamentLeaderboard tournamentId={id} />
            )}
        </div>
    );
};

export default TournamentDetail;