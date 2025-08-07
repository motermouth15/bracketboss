import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import './OverallLeaderboard.css';

const API_URL = '/api';

const OverallLeaderboard = () => {
    const [data, setData] = useState(null);
    const [filters, setFilters] = useState(() => {
        const endDate = new Date();
        const startDate = new Date();
        startDate.setMonth(startDate.getMonth() - 3);
        return {
            startDate: startDate.toISOString().split('T')[0],
            endDate: endDate.toISOString().split('T')[0],
        };
    });
    const [currentPage, setCurrentPage] = useState(1);
    const [limit, setLimit] = useState(10);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchLeaderboard = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams({ ...filters, page: currentPage, limit });
            const response = await axios.get(`${API_URL}/leaderboard/overall?${params.toString()}`);
            setData(response.data);
        } catch (err) {
            setError('Failed to load leaderboard data.');
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, [filters, currentPage, limit]);

    useEffect(() => {
        fetchLeaderboard();
    }, [fetchLeaderboard]);

    const handleApplyFilters = () => {
        setCurrentPage(1);
        fetchLeaderboard();
    };

    if (loading && !data) return <p className="message">Loading leaderboard...</p>;
    if (error) return <p className="message message-error">{error}</p>;
    if (!data) return null;

    const { filteredStats, overallStats } = data;
    const { players, games } = filteredStats;

    return (
        <div className="overall-leaderboard-container">
            <div className="filters-container">
                {/* Date Filters */}
            </div>

            <div className="stats-grid">
                <div className="stat-card">
                    <h4>Most Prolific Winner</h4>
                    <p>{overallStats.most_prolific_winner || 'N/A'}</p>
                    <span>All-Time</span>
                </div>
                <div className="stat-card">
                    <h4>Total Tournaments</h4>
                    <p>{overallStats.total_tournaments}</p>
                    <span>All-Time</span>
                </div>
                <div className="stat-card">
                    <h4>Active Players</h4>
                    <p>{overallStats.total_players}</p>
                    <span>All-Time</span>
                </div>
            </div>

            <div className="filtered-section">
                <h2>Filtered Stats ({filters.startDate} to {filters.endDate})</h2>
                <div className="filtered-stats-layout">
                    <div className="player-stats-table">
                        <h3>Top Players</h3>
                        <table>
                            <thead>
                                <tr>
                                    <th>Rank</th>
                                    <th>Player</th>
                                    <th>Wins</th>
                                    <th>Matches</th>
                                </tr>
                            </thead>
                            <tbody>
                                {players.data.map((p, index) => (
                                    <tr key={p.id}>
                                        <td>{((currentPage - 1) * limit) + index + 1}</td>
                                        <td>{p.name}</td>
                                        <td>{p.matches_won}</td>
                                        <td>{p.matches_played}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <div className="pagination-controls">
                            <button onClick={() => setCurrentPage(p => p - 1)} disabled={currentPage <= 1}>Previous</button>
                            <span>Page {players.pagination.currentPage} of {players.pagination.totalPages}</span>
                            <button onClick={() => setCurrentPage(p => p + 1)} disabled={currentPage >= players.pagination.totalPages}>Next</button>
                        </div>
                    </div>
                    <div className="game-stats-list">
                        <h3>Game Stats</h3>
                        <ul>
                            {games.map(g => (
                                <li key={g.game}>
                                    <strong>{g.game}</strong>
                                    <span>{g.tournament_count} Tournaments</span>
                                    <span>Top Player: {g.top_player || 'N/A'}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default OverallLeaderboard;