import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import './AllTournaments.css';

const API_URL = '/api';

const AllTournaments = () => {
    const [data, setData] = useState({ tournaments: [], pagination: {} });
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
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchTournaments = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams({ ...filters, page: currentPage, limit: 15 });
            const response = await axios.get(`${API_URL}/tournaments/archive?${params.toString()}`);
            setData(response.data);
        } catch (err) {
            setError('Failed to load tournaments.');
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, [filters, currentPage]);

    useEffect(() => {
        fetchTournaments();
    }, [fetchTournaments]);

    const handleFilterChange = (e) => {
        setFilters(prev => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleApplyFilters = () => {
        setCurrentPage(1);
        // The fetch is triggered by the useEffect hook when currentPage/filters change,
        // but we call it here to ensure it runs immediately after a button click.
        fetchTournaments();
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
        setFilters({
            startDate: startDate.toISOString().split('T')[0],
            endDate: endDate.toISOString().split('T')[0],
        });
        setCurrentPage(1);
    };

    const { tournaments, pagination } = data;

    return (
        <div className="all-tournaments-container">
            <h1>Tournament Archive</h1>
            <div className="filters-container">
                <div className="date-filters">
                    <label>Start Date: <input type="date" name="startDate" value={filters.startDate} onChange={handleFilterChange} /></label>
                    <label>End Date: <input type="date" name="endDate" value={filters.endDate} onChange={handleFilterChange} /></label>
                    <button onClick={handleApplyFilters}>Apply</button>
                </div>
                <div className="quick-filters">
                    <button onClick={() => setDateRange(90)}>Last 90 Days</button>
                    <button onClick={() => setDateRange(365)}>Last 365 Days</button>
                    <button onClick={() => setDateRange('lastYear')}>Last Calendar Year</button>
                </div>
            </div>

            {loading && <p className="message">Loading...</p>}
            {error && <p className="message message-error">{error}</p>}
            {!loading && !error && (
                <>
                    <div className="table-container">
                        <table className="tournaments-table">
                            <thead>
                                <tr>
                                    <th>Name</th>
                                    <th>Game</th>
                                    <th>Status</th>
                                    <th>Participants</th>
                                    <th>Start Date</th>
                                </tr>
                            </thead>
                            <tbody>
                                {tournaments.map(t => (
                                    <tr key={t.id}>
                                        <td><Link to={`/tournaments/${t.id}`}>{t.name}</Link></td>
                                        <td>{t.game}</td>
                                        <td>{t.status}</td>
                                        <td>{t.participant_count}</td>
                                        <td>{new Date(t.starts_at).toLocaleDateString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="pagination-controls">
                        <button onClick={() => setCurrentPage(p => p - 1)} disabled={currentPage <= 1}>Previous</button>
                        <span>Page {pagination.currentPage} of {pagination.totalPages}</span>
                        <button onClick={() => setCurrentPage(p => p + 1)} disabled={currentPage >= pagination.totalPages}>Next</button>
                    </div>
                </>
            )}
        </div>
    );
};

export default AllTournaments;