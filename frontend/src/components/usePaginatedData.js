import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';

const API_URL = '/api';

export const usePaginatedData = (apiUrl, initialLimit = 10) => {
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
    const [limit, setLimit] = useState(initialLimit);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchData = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams({ ...filters, page: currentPage, limit });
            const response = await axios.get(`${API_URL}${apiUrl}?${params.toString()}`);
            setData(response.data);
        } catch (err) {
            setError(`Failed to load data from ${apiUrl}.`);
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, [apiUrl, filters, currentPage, limit]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    return {
        data,
        loading,
        error,
        filters,
        setFilters,
        currentPage,
        setCurrentPage,
        limit,
        setLimit
    };
};