import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = '/api';

const TournamentLeaderboard = ({ tournamentId }) => {
    const [leaderboard, setLeaderboard] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const fetchLeaderboard = async () => {
            try {
                setLoading(true);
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

    if (loading) return <div className="message">Loading leaderboard...</div>;
    if (error) return <div className="message">{error}</div>;

    return (
        <div className="leaderboard-table-container">
            <table className="leaderboard-table">
                <thead>
                    <tr>
                        <th>Rank</th>
                        <th>Player</th>
                        <th>Matches Played</th>
                        <th>Matches Won</th>
                    </tr>
                </thead>
                <tbody>
                    {leaderboard.map((player, index) => (
                        <tr key={player.id}>
                            <td>{index + 1}</td>
                            <td>{player.name}</td>
                            <td>{player.matches_played}</td>
                            <td>{player.matches_won}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

export default TournamentLeaderboard;
