import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { FaGamepad, FaClock, FaHourglassHalf } from 'react-icons/fa';
import DateTimePicker from 'react-datetime-picker';
import MatchCard from './MatchCard';
import TournamentLeaderboard from './TournamentLeaderboard.js';
import AdminEnrollment from './AdminEnrollment';
import ScheduleView from './ScheduleView';
import EditTournamentModal from './EditTournamentModal.js';
import './TournamentDetail.css';
import 'react-datetime-picker/dist/DateTimePicker.css';
import 'react-calendar/dist/Calendar.css';
import 'react-clock/dist/Clock.css';
import { useParams, useNavigate } from 'react-router-dom';

const API_URL = '/api';

const TournamentDetail = ({ user }) => {
    const { id } = useParams();
    const [tournament, setTournament] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(''); // For permanent page errors
    const [feedback, setFeedback] = useState({ text: '', type: '' }); // For temporary user feedback
    const [activeTab, setActiveTab] = useState('bracket');
    const [blackouts, setBlackouts] = useState([]);
    const [newBlackoutStart, setNewBlackoutStart] = useState(new Date());
    const [newBlackoutEnd, setNewBlackoutEnd] = useState(new Date());
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const navigate = useNavigate(); // Add this line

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

    // Sync local blackout state when tournament data is fetched or updated
    useEffect(() => {
        if (tournament?.blackout_times) {
            setBlackouts(tournament.blackout_times.map(b => ({
                start: new Date(b.start),
                end: new Date(b.end)
            })));
        } else {
            setBlackouts([]);
        }
    }, [tournament]);
    // Helper function to show temporary feedback messages
    const showTemporaryFeedback = (text, type = 'success') => {
        const duration = type === 'error' ? 6000 : 4000; // 6s for errors, 4s for success
        setFeedback({ text, type });
        setTimeout(() => setFeedback({ text: '', type: '' }), duration);
    };

    const handleEnrollmentSuccess = (newParticipantList) => {
        setTournament(prev => ({
            ...prev,
            participants: newParticipantList
        }));
        showTemporaryFeedback('User enrolled successfully!');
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
            showTemporaryFeedback(err.response?.data?.message || 'Failed to generate bracket.', 'error');
        }
    };

    const handleDeclareWinner = async (matchId, winnerId) => {
        try {
            // API should return the full, updated list of matches for the tournament
            const { data: updatedMatches } = await axios.post(`${API_URL}/matches/${matchId}/winner`, { winnerId });
            setTournament(prev => ({ ...prev, matches: updatedMatches }));
        } catch (err) {
            showTemporaryFeedback(err.response?.data?.message || 'Failed to declare winner.', 'error');
        }
    };

    const handleDeleteTournament = async () => {
        if (!window.confirm("Are you sure you want to permanently delete this tournament? This cannot be undone.")) {
            return;
        }
        try {
            await axios.delete(`${API_URL}/tournaments/${id}`);
            // On success, redirect the user back to the main dashboard
            navigate('/');
        } catch (err) {
            showTemporaryFeedback(err.response?.data?.message || 'Failed to delete tournament.', 'error');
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
            showTemporaryFeedback(err.response?.data?.message || 'Failed to reset match.', 'error');
        }
    };

    const handleToggleEnrollment = async () => {
        const newStatus = tournament.enrollment === 'Open' ? 'Closed' : 'Open';
        const confirmText = `Are you sure you want to ${newStatus.toLowerCase()} enrollment for this tournament?`;

        if (window.confirm(confirmText)) {
            try {
                const { data: updatedTournament } = await axios.put(`${API_URL}/tournaments/${id}/enrollment`, { enrollment: newStatus });
                setTournament(prev => ({ ...prev, ...updatedTournament })); // Update local state with the full returned object
                showTemporaryFeedback(`Enrollment is now ${newStatus}.`);
            } catch (err) {
                showTemporaryFeedback(err.response?.data?.message || 'Failed to update enrollment status.', 'error');
            }
        }
    };

    const handleSelfEnroll = async () => {
        // Optimistic update: add user to participants list immediately
        const originalParticipants = tournament.participants;
        const newParticipant = { id: user.id, name: user.name, username: user.username };
        setTournament(prev => ({
            ...prev,
            participants: [...prev.participants, newParticipant]
        }));

        try {
            await axios.post(`${API_URL}/tournaments/${id}/enroll`);
            showTemporaryFeedback('Successfully enrolled!');
        } catch (err) {
            // Revert on error
            setTournament(prev => ({ ...prev, participants: originalParticipants }));
            showTemporaryFeedback(err.response?.data?.message || 'Failed to enroll.', 'error');
        }
    };

    const handleSelfUnenroll = async () => {
        // Optimistic update: remove user from participants list immediately
        const originalParticipants = tournament.participants;
        setTournament(prev => ({
            ...prev,
            participants: prev.participants.filter(p => p.id !== user.id)
        }));

        try {
            await axios.delete(`${API_URL}/tournaments/${id}/enroll`);
            showTemporaryFeedback('Successfully unenrolled.');
        } catch (err) {
            // Revert on error
            setTournament(prev => ({ ...prev, participants: originalParticipants }));
            showTemporaryFeedback(err.response?.data?.message || 'Failed to unenroll.', 'error');
        }
    };

    const handleResetBracket = async () => {
        if (!window.confirm("Are you sure you want to reset the bracket? All matches will be deleted and enrollment will be re-opened.")) {
            return;
        }
        try {
            // The API will return the updated tournament object
            const { data: updatedTournament } = await axios.delete(`${API_URL}/tournaments/${id}/bracket`);
            setTournament(updatedTournament); // Use the response to update state directly
            showTemporaryFeedback('Bracket has been reset successfully.');
        } catch (err) {
            showTemporaryFeedback(err.response?.data?.message || 'Failed to reset bracket.', 'error');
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
            showTemporaryFeedback('Participant removed successfully.');
        } catch (err) {
            showTemporaryFeedback(err.response?.data?.message || 'Failed to remove participant.', 'error');
        }
    };

    const handleGenerateSchedule = async () => {
        if (!window.confirm("This will generate a schedule for all pending matches based on the tournament's start time. Continue?")) {
            return;
        }
        try {
            const { data: responseData } = await axios.post(`${API_URL}/tournaments/${id}/schedule`);
            // The API might return a message object or an array of matches.
            if (Array.isArray(responseData)) {
                setTournament(prev => ({ ...prev, matches: responseData }));
                showTemporaryFeedback('Schedule generated successfully!');
            } else {
                // If it's not an array, it's likely the message object.
                showTemporaryFeedback(responseData.message || 'Schedule is already up to date.');
            }
            setActiveTab('schedule'); // Switch to the schedule tab
        } catch (err) {
            showTemporaryFeedback(err.response?.data?.message || 'Failed to generate schedule.', 'error');
        }
    };

    const handleAddBlackout = () => {
        if (newBlackoutEnd <= newBlackoutStart) {
            showTemporaryFeedback("Blackout end time must be after the start time.", 'error');
            return;
        }
        setBlackouts([...blackouts, { start: newBlackoutStart, end: newBlackoutEnd }]);
    };

    const handleRemoveBlackout = (indexToRemove) => {
        setBlackouts(blackouts.filter((_, index) => index !== indexToRemove));
    };

    const handleUpdateTournamentSettings = async () => {
        try {
            // We send the whole tournament object back, with the updated blackouts list
            const updatedTournamentData = {
                ...tournament,
                blackout_times: blackouts,
            };
            // The PUT request returns the updated tournament object.
            // We can use this response to update state directly, avoiding a separate refetch.
            const { data: updatedTournament } = await axios.put(`${API_URL}/tournaments/${id}`, updatedTournamentData);
            setTournament(prev => ({ ...prev, ...updatedTournament }));
            showTemporaryFeedback('Schedule settings updated successfully!');
        } catch (err) {
            showTemporaryFeedback(err.response?.data?.message || 'Failed to update tournament settings.', 'error');
        }
    };

    if (loading) return <div className="message">Loading...</div>;
    if (error) return <div className="message">{error}</div>;
    if (!tournament) return <div className="message">Tournament not found.</div>;

    const isEnrolled = tournament.participants.some(p => p.id === user?.id);
    const isFull = tournament.max_participants !== null && tournament.participants.length >= tournament.max_participants;

    const handleUpdateSuccess = (updatedTournament) => {
        setTournament(prev => ({ ...prev, ...updatedTournament }));
        setIsEditModalOpen(false);
        showTemporaryFeedback('Tournament details updated successfully!');
    };

    return (
        <div className="tournament-detail-container">
            {isEditModalOpen && <EditTournamentModal tournament={tournament} onClose={() => setIsEditModalOpen(false)} onUpdateSuccess={handleUpdateSuccess} />}
            <header className="tournament-detail-header">
                <h1>{tournament.name}</h1>
                <h2 className="game-title"><FaGamepad className="detail-icon" /> {tournament.game}</h2>
                <div className="tournament-meta-details">
                    <span className="meta-item"><FaClock className="detail-icon" /> <strong>Match Time:</strong> {tournament.match_time_minutes} minutes</span>
                    <span className="meta-item"><FaHourglassHalf className="detail-icon" /> <strong>Cool-down:</strong> {tournament.cool_off_minutes} minutes</span>
                </div>
            </header>

            {feedback.text && (
                <p className={`message message-feedback message-${feedback.type}`}>{feedback.text}</p>
            )}

            {user && user.is_admin ? (
                <div className="admin-actions">
                    <button onClick={() => setIsEditModalOpen(true)} className="button-secondary">Edit Details</button>
                    {tournament.matches.length === 0 && tournament.participants.length >= 2 && (
                        <button onClick={handleGenerateBracket} className="button-primary">Generate Bracket</button>
                    )}
                    {tournament.matches.length > 0 && tournament.matches.some(m => !m.scheduled_start_time) && (
                        <button onClick={handleGenerateSchedule} className="button-primary">Generate Schedule</button>
                    )}
                    {tournament.status === 'Upcoming' && (
                        <button onClick={handleToggleEnrollment} className="button-secondary">{tournament.enrollment === 'Open' ? 'Close Enrollment' : 'Open Enrollment'}</button>
                    )}
                    {tournament.matches.length > 0 && (
                        <button onClick={handleResetBracket} className="button-danger">Reset Bracket</button>
                    )}
                    <button onClick={handleDeleteTournament} className="button-danger">Delete Tournament</button>
                </div>
            ) : null}

            {user && !user.is_admin && tournament.enrollment === 'Open' && (
                <div className="user-actions">
                    {isEnrolled ? (
                        <button onClick={() => {
                            if (window.confirm("Are you sure you want to unenroll from this tournament?")) handleSelfUnenroll();
                        }} className="button-danger">Unenroll from Tournament</button>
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
                <button className={`tab-button ${activeTab === 'schedule' ? 'active' : ''}`} onClick={() => setActiveTab('schedule')}>Schedule</button>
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

            {activeTab === 'schedule' && (
                <>
                    {user && user.is_admin && tournament.status === 'Upcoming' && (
                        <div className="admin-settings-panel">
                            <h3>Schedule Settings</h3>
                            <p>Block out times when matches should not be scheduled. Changes here must be saved before generating a schedule.</p>
                            <div className="blackout-list">
                                {blackouts.map((b, index) => (
                                    <div key={index} className="blackout-item">
                                        <span>
                                            {b.start.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })} - {b.end.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                                        </span>
                                        <button onClick={() => handleRemoveBlackout(index)} className="remove-btn" title="Remove Blackout">&times;</button>
                                    </div>
                                ))}
                                {blackouts.length === 0 && <p>No blackout periods defined.</p>}
                            </div>
                            <div className="add-blackout-form">
                                <h4>Add New Blackout</h4>
                                <div className="date-picker-group">
                                    <label>Start:</label>
                                    <DateTimePicker onChange={setNewBlackoutStart} value={newBlackoutStart} />
                                </div>
                                <div className="date-picker-group">
                                    <label>End:</label>
                                    <DateTimePicker onChange={setNewBlackoutEnd} value={newBlackoutEnd} />
                                </div>
                                <button onClick={handleAddBlackout}>Add Blackout Period</button>
                            </div>
                            <button onClick={handleUpdateTournamentSettings} className="button-primary save-settings-btn">Save Schedule Settings</button>
                        </div>
                    )}
                    <ScheduleView matches={tournament.matches} blackoutTimes={tournament.blackout_times} />
                </>
            )}
        </div>
    );
};

export default TournamentDetail;