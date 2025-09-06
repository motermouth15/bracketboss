import React, { createContext, useState, useContext, useEffect } from 'react';
import axios from 'axios';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

const API_URL = '/api';

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const checkStatus = async () => {
            try {
                const { data } = await axios.get(`${API_URL}/status`);
                if (data.isAuthenticated) {
                    setUser(data.user);
                }
            } catch (error) {
                console.error("Failed to check auth status:", error);
            } finally {
                setIsLoading(false);
            }
        };
        checkStatus();
    }, []);

    const login = (loggedInUser) => {
        setUser(loggedInUser);
    };

    const logout = async () => {
        await axios.post(`${API_URL}/logout`);
        setUser(null);
    };

    const value = {
        user,
        login,
        logout,
        isAuthenticated: !!user,
    };

    // Don't render children until the initial auth check is complete
    return <AuthContext.Provider value={value}>{!isLoading && children}</AuthContext.Provider>;
};

