import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useAuth } from './AuthContext';

const ThemeContext = createContext();

export const useTheme = () => useContext(ThemeContext);

export const ThemeProvider = ({ children }) => {
  const [theme, setThemeState] = useState('default');
  const [isLoading, setIsLoading] = useState(true);
  const { user } = useAuth(); // Get user from our new Auth context

  // On initial load, fetch the global theme from the server
  useEffect(() => {
    const fetchTheme = async () => {
      try {
        const response = await axios.get('/api/settings/theme');
        const serverTheme = response.data?.theme || 'default';
        setThemeState(serverTheme);
        document.body.setAttribute('data-theme', serverTheme);
      } catch (error) {
        console.error('Failed to fetch theme:', error);
        document.body.setAttribute('data-theme', 'default');
      } finally {
        setIsLoading(false);
      }
    };

    fetchTheme();
  }, []);

  const setTheme = useCallback(async (newTheme) => {
    const oldTheme = theme;
    setThemeState(newTheme);
    document.body.setAttribute('data-theme', newTheme);

    // Only admins can persist the change globally
    if (user?.is_admin) {
      try {
        await axios.put('/api/settings/theme', { theme: newTheme });
      } catch (error) {
        console.error('Failed to update theme:', error);
        setThemeState(oldTheme); // Revert on error
        document.body.setAttribute('data-theme', oldTheme);
      }
    }
  }, [theme, user]);

  // Don't render the app until the theme is loaded to prevent a theme flash
  return <ThemeContext.Provider value={{ theme, setTheme }}>{!isLoading && children}</ThemeContext.Provider>;
};