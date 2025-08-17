import React, { useState, useEffect } from 'react';
import { usePaginatedData } from '../hooks/usePaginatedData';
import './OverallLeaderboard.css';

const OverallLeaderboard = () => {
    const {
        data,
        loading,
        error,
        filters,
        setFilters,
        currentPage,
        setCurrentPage,
        limit,
    } = usePaginatedData('/leaderboard/overall', 10);

    // A separate state for the input fields to avoid refetching on every keystroke
    const [inputFilters, setInputFilters] = useState(filters);

    useEffect(() => {
        // When the active filters change (e.g., on initial load), update the input fields
        setInputFilters(filters);
    }, [filters]);

    const handleFilterInputChange = (e) => {
        setInputFilters(prev => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleApplyFilters = () => {
        setCurrentPage(1);
        setFilters(inputFilters);
    };

    const setDateRange = (days) => {
        const endDate = new Date();
        const startDate = new Date();
        if (days === 'lastYear') {
            const lastYear = endDate.getFullYear() - 1;
            startDate.setFullYear(lastYear, 0, 1);
            endDate.setFullYear(lastYear, 11, 31);
        } else {
            startDate.setDate(endDate.getDate() - days);
        }
        const newFilters = {
            startDate: startDate.toISOString().split('T')[0],
            endDate: endDate.toISOString().split('T')[0],
        };
        setInputFilters(newFilters);
        setFilters(newFilters);
        setCurrentPage(1);
    };

    if (loading && !data) return <p className="message">Loading leaderboard...</p>;
    if (error) return <p className="message message-error">{error}</p>;
    if (!data) return null;

    const { filteredStats, overallStats } = data;
    const { players, games } = filteredStats;

    return (
        <div className="overall-leaderboard-container">
            <div className="filters-container">
                <div className="date-filters">
                    <label>Start Date: <input type="date" name="startDate" value={inputFilters.startDate} onChange={handleFilterInputChange} /></label>
                    <label>End Date: <input type="date" name="endDate" value={inputFilters.endDate} onChange={handleFilterInputChange} /></label>
                    <button onClick={handleApplyFilters}>Apply</button>
                </div>
                <div className="quick-filters">
                    <button onClick={() => setDateRange(90)}>Last 90 Days</button>
                    <button onClick={() => setDateRange(365)}>Last 365 Days</button>
                    <button onClick={() => setDateRange('lastYear')}>Last Calendar Year</button>
                </div>
            </div>

            <div className="stats-grid">
                <div className="stat-card">
                    <h4>Most Prolific Winner</h4>
                    <p>
                        {overallStats.most_prolific_winner
                            ? `${overallStats.most_prolific_winner.name} (${overallStats.most_prolific_winner.wins} Wins)`
                            : 'N/A'}
                    </p>
                    <span>All-Time</span>
                </div>
                <div className="stat-card">
                    <h4>Finished Tournaments</h4>
                    <p>{overallStats.total_tournaments}</p>
                    <span>All-Time</span>
                </div>
                <div className="stat-card">
                    <h4>Active Players</h4>
                    <p>{overallStats.total_players}</p>
                    <span>All-Time</span>
                </div>
            </div>

            <div className={`filtered-section ${loading ? 'reloading' : ''}`}>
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
                                    <th>Win Rate</th>
                                    <th>Tournaments (Win %)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {players.data.map((p, index) => (
                                    <tr key={p.id} className={index === 0 && currentPage === 1 ? 'top-player-row' : ''}>
                                        <td>{((currentPage - 1) * limit) + index + 1}</td>
                                        <td>{p.name}</td>
                                        <td>{p.matches_won}</td>
                                        <td>{p.matches_played}</td>
                                        <td>{parseFloat(p.win_rate).toFixed(1)}%</td>
                                        <td>{p.tournaments_won} / {p.tournaments_played} ({parseFloat(p.tournament_win_rate).toFixed(1)}%)</td>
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