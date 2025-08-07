import React, { useState, useEffect } from 'react';
import { Routes, Route } from 'react-router-dom';
import axios from 'axios';
import Header from './components/Header';
import Dashboard from './components/Dashboard';
import LoginModal from './components/LoginModal';
import TournamentDetail from './components/TournamentDetail';
import UserManagement from './components/UserManagement';
import AllTournaments from './components/AllTournaments';
import OverallLeaderboard from './components/OverallLeaderboard';
import './App.css';

// Configure axios to send credentials (like cookies) with requests
axios.defaults.withCredentials = true;

// Use a relative URL for the API. This allows the browser to make requests
// to the same host and port it's currently on (e.g., http://localhost),
// where our Nginx proxy will intercept and correctly route them to the backend.
const API_URL = '/api';

function App() {
  const [user, setUser] = useState(null);
  const [message, setMessage] = useState('');
  const [isLoginModalOpen, setLoginModalOpen] = useState(false);
  const [messageTimeoutId, setMessageTimeoutId] = useState(null);

  // Check login status on component mount
  useEffect(() => {
    const checkStatus = async () => {
      try {
        const { data } = await axios.get(`${API_URL}/status`);
        if (data.isAuthenticated) {
          setUser(data.user);
        }
      } catch (error) {
        // This provides much more specific feedback in the UI
        if (error.response) {
          // The server responded with a 4xx or 5xx error
          setMessage(`API Error: The backend service responded with status ${error.response.status}. This indicates a server-side issue. Please check the backend logs.`);
        } else if (error.request) {
          // The request was made but no response was received (e.g., network error)
          setMessage('API Network Error: No response from the backend service. It may be down, unhealthy, or unreachable by the proxy.');
        } else {
          setMessage(`API Client Error: ${error.message}`);
        }
      }
    };
    checkStatus();
  }, []);

  // Function to show a message and have it disappear after a few seconds
  const showTemporaryMessage = (msg) => {
    // If there's an existing message timeout, clear it first.
    if (messageTimeoutId) {
      clearTimeout(messageTimeoutId);
    }
    setMessage(msg);
    const newTimeoutId = setTimeout(() => setMessage(''), 3000);
    setMessageTimeoutId(newTimeoutId);
  };

  const onLoginSuccess = (loggedInUser) => {
    setUser(loggedInUser);
    setLoginModalOpen(false);
    showTemporaryMessage(`Welcome, ${loggedInUser.name}!`);
  };

  const handleLogout = async () => {
    try {
      await axios.post(`${API_URL}/logout`);
      setUser(null);
      showTemporaryMessage('Logged out successfully.');
    } catch (error) {
      setMessage('Logout failed.');
      console.error('Logout error:', error);
    }
  };

  return (
    <div className="app-container">
      <Header user={user} onLoginClick={() => setLoginModalOpen(true)} handleLogout={handleLogout} />
      <main>
        {message && <p className="message">{message}</p>}
        <Routes>
          <Route path="/" element={<Dashboard user={user} />} />
          <Route path="/tournaments/:id" element={<TournamentDetail user={user} />} />
          <Route path="/tournaments/all" element={<AllTournaments />} />
          {/* Add a protected route for User Management */}
          <Route
            path="/admin/users"
            element={
              (user && user.is_admin)
                ? <UserManagement />
                : <div className="message">Access Denied. You must be an admin to view this page.</div>
            }
          />
        </Routes>
      </main>
      {isLoginModalOpen && (
        <LoginModal onClose={() => setLoginModalOpen(false)} onLoginSuccess={onLoginSuccess} />
      )}
    </div>
  );
}

export default App;
