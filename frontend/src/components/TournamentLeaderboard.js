import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './TournamentLeaderboard.css';

const API_URL = '/api';

const TournamentLeaderboard = ({ tournamentId }) => {
    const [leaderboard, setLeaderboard] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const fetchLeaderboard = async () => {
            if (!tournamentId) return;
            setLoading(true);
            setError('');
            try {
                const { data } = await axios.get(`${API_URL}/tournaments/${tournamentId}/leaderboard`);
                setLeaderboard(data);
            } catch (err) {
                setError('Failed to load leaderboard.');
                console.error(err);
            } finally {
                setLoading(false);
            }
        };

        fetchLeaderboard();
    }, [tournamentId]);

    if (loading) return <p className="message">Loading leaderboard...</p>;
    if (error) return <p className="message message-error">{error}</p>;
    if (leaderboard.length === 0) return <p>No match data available for the leaderboard yet.</p>;

    return (
        <div className="leaderboard-container">
            <table className="leaderboard-table">
                <thead>
                    <tr>
                        <th>Rank</th>
                        <th>Player</th>
                        <th>Wins</th>
                        <th>Matches Played</th>
                        <th>Win Rate</th>
                    </tr>
                </thead>
                <tbody>
                    {leaderboard.map((player, index) => (
                        <tr key={player.id}>
                            <td>{index + 1}</td>
                            <td>{player.name}</td>
                            <td>{player.matches_won}</td>
                            <td>{player.matches_played}</td>
                            <td>{parseFloat(player.win_rate).toFixed(1)}%</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

export default TournamentLeaderboard;