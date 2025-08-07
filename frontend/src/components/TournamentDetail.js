import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import MatchCard from './MatchCard';
import TournamentLeaderboard from './TournamentLeaderboard.js';
import AdminEnrollment from './AdminEnrollment';
import './TournamentDetail.css';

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

    const handleEnrollmentSuccess = (newParticipantList) => {
        setTournament(prev => ({
            ...prev,
            participants: newParticipantList
        }));
        showTemporaryMessage('User enrolled successfully!');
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

    const handleToggleEnrollment = async () => {
        const newStatus = tournament.enrollment === 'Open' ? 'Closed' : 'Open';
        const confirmText = `Are you sure you want to ${newStatus.toLowerCase()} enrollment for this tournament?`;

        if (window.confirm(confirmText)) {
            try {
                const { data: updatedTournament } = await axios.put(`${API_URL}/tournaments/${id}/enrollment`, { enrollment: newStatus });
                setTournament(prev => ({ ...prev, ...updatedTournament })); // Update local state with the full returned object
                showTemporaryMessage(`Enrollment is now ${newStatus}.`);
            } catch (err) {
                showTemporaryMessage(err.response?.data?.message || 'Failed to update enrollment status.');
            }
        }
    };

    const handleSelfEnroll = async () => {
        try {
            await axios.post(`${API_URL}/tournaments/${id}/enroll`);
            showTemporaryMessage('Successfully enrolled!');
            // Refetch tournament data to update participant list and button state
            fetchTournament();
        } catch (err) {
            showTemporaryMessage(err.response?.data?.message || 'Failed to enroll.');
        }
    };

    const handleSelfUnenroll = async () => {
        if (!window.confirm("Are you sure you want to unenroll from this tournament?")) {
            return;
        }
        try {
            await axios.delete(`${API_URL}/tournaments/${id}/enroll`);
            showTemporaryMessage('Successfully unenrolled.');
            // Refetch tournament data to update participant list and button state
            fetchTournament();
        } catch (err) {
            showTemporaryMessage(err.response?.data?.message || 'Failed to unenroll.');
        }
    };

    const handleResetBracket = async () => {
        if (!window.confirm("Are you sure you want to reset the bracket? All matches will be deleted and enrollment will be re-opened.")) {
            return;
        }
        try {
            // The API will return the updated tournament object
            const { data: updatedTournament } = await axios.delete(`${API_URL}/tournaments/${id}/bracket`);
            showTemporaryMessage('Bracket has been reset successfully.');
            fetchTournament(); // Refetch to get the full updated state
        } catch (err) {
            showTemporaryMessage(err.response?.data?.message || 'Failed to reset bracket.');
        }
    };

    const handleRemoveParticipant = async (participantId) => {
        if (!window.confirm("Are you sure you want to remove this participant?")) {
            return;
        }
        try {
            const { data: newParticipantList } = await axios.delete(`${API_URL}/tournaments/${id}/participants/${participantId}`);
            setTournament(prev => ({
                ...prev,
                participants: newParticipantList
            }));
            showTemporaryMessage('Participant removed successfully.');
        } catch (err) {
            showTemporaryMessage(err.response?.data?.message || 'Failed to remove participant.');
        }
    };

    if (loading) return <div className="message">Loading...</div>;
    if (error) return <div className="message">{error}</div>;
    if (!tournament) return <div className="message">Tournament not found.</div>;

    const isEnrolled = tournament.participants.some(p => p.id === user?.id);
    const isFull = tournament.max_participants !== null && tournament.participants.length >= tournament.max_participants;

    return (
        <div className="tournament-detail-container">
            <header className="tournament-detail-header">
                <h1>{tournament.name}</h1>
                <h2>{tournament.game}</h2>
            </header>

            {message && <p className="message message-feedback">{message}</p>}

            {user && user.is_admin ? (
                <div className="admin-actions">
                    {tournament.matches.length === 0 && tournament.participants.length >= 2 && (
                        <button onClick={handleGenerateBracket}>Generate Bracket</button>
                    )}
                    {tournament.matches.length > 0 && tournament.matches.every(m => m.winner_id === null) && (
                        <button onClick={handleResetBracket} className="button-danger">Reset Bracket</button>
                    )}
                    {tournament.status === 'Upcoming' && (
                        <button onClick={handleToggleEnrollment} className="button-secondary">{tournament.enrollment === 'Open' ? 'Close Enrollment' : 'Open Enrollment'}</button>
                    )}
                </div>
            ) : null}

            {user && !user.is_admin && tournament.enrollment === 'Open' && (
                <div className="user-actions">
                    {isEnrolled ? (
                        <button onClick={handleSelfUnenroll} className="button-danger">Unenroll from Tournament</button>
                    ) : isFull ? (
                        <button className="button-primary" disabled>Tournament Full</button>
                    ) : (
                        <button onClick={handleSelfEnroll} className="button-primary">Enroll in Tournament</button>
                    )}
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
                            {user && user.is_admin && tournament.enrollment === 'Open' && !isFull ? (
                                <AdminEnrollment tournamentId={id} onEnrollmentSuccess={handleEnrollmentSuccess} />
                            ) : null}
                            {user && user.is_admin && tournament.enrollment === 'Open' && isFull ? (
                                <div className="admin-enrollment-section"><p>Tournament is full. No more participants can be added.</p></div>
                            ) : null}
                            <h3>Participants ({tournament.participants.length}{tournament.max_participants && ` / ${tournament.max_participants}`})</h3>
                            <ul>
                                {tournament.participants.map(p => (
                                    <li key={p.id}>
                                        <span>{p.name}</span>
                                        {user && user.is_admin && tournament.enrollment === 'Open' ? (
                                            <button className="remove-participant-btn" title={`Remove ${p.name}`} onClick={() => handleRemoveParticipant(p.id)}>&times;</button>
                                        ) : null}
                                    </li>
                                ))}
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