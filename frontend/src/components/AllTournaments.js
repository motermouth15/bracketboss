import React, { useState, useEffect } from 'react';
import { usePaginatedData } from '../hooks/usePaginatedData';
import { Link } from 'react-router-dom';
import './AllTournaments.css';

const AllTournaments = () => {
    const {
        data,
        loading,
        error,
        filters,
        setFilters,
        currentPage,
        setCurrentPage,
    } = usePaginatedData('/tournaments/archive', 15);

    const [inputFilters, setInputFilters] = useState(filters);

    useEffect(() => {
        setInputFilters(filters);
    }, [filters]);

    const handleFilterChange = (e) => {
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

    if (loading && !data) return <p className="message">Loading...</p>;
    if (error) return <p className="message message-error">{error}</p>;
    if (!data) return null;

    const { tournaments, pagination } = data;

    return (
        <div className="all-tournaments-container">
            <h1>Tournament Archive</h1>
            <div className="filters-container">
                <div className="date-filters">
                    <label>Start Date: <input type="date" name="startDate" value={inputFilters.startDate} onChange={handleFilterChange} /></label>
                    <label>End Date: <input type="date" name="endDate" value={inputFilters.endDate} onChange={handleFilterChange} /></label>
                    <button onClick={handleApplyFilters}>Apply</button>
                </div>
                <div className="quick-filters">
                    <button onClick={() => setDateRange(90)}>Last 90 Days</button>
                    <button onClick={() => setDateRange(365)}>Last 365 Days</button>
                    <button onClick={() => setDateRange('lastYear')}>Last Calendar Year</button>
                </div>
            </div>

            {!loading && (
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