import React, { useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import axios from 'axios';
import Header from './components/Header';
import Dashboard from './components/Dashboard';
import LoginModal from './components/login/LoginModal'; // Corrected import path
import TournamentDetail from './components/TournamentDetail';
import UserManagement from './components/UserManagement';
import AllTournaments from './components/AllTournaments';
import OverallLeaderboard from './components/OverallLeaderboard';
import Footer from './components/Footer/Footer';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import './App.css';

// Configure axios to send credentials (like cookies) with requests
axios.defaults.withCredentials = true;

// Use a relative URL for the API. This allows the browser to make requests
// to the same host and port it's currently on (e.g., http://localhost),
// where our Nginx proxy will intercept and correctly route them to the backend.
const API_URL = '/api';

function AppContent() {
  const { user, login, logout } = useAuth();
  const [message, setMessage] = useState('');
  const [isLoginModalOpen, setLoginModalOpen] = useState(false);
  const [messageTimeoutId, setMessageTimeoutId] = useState(null);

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
    login(loggedInUser);
    setLoginModalOpen(false);
    showTemporaryMessage(`Welcome, ${loggedInUser.name}!`);
  };

  const handleLogout = async () => {
    try {
      await logout();
      showTemporaryMessage('Logged out successfully.');
    } catch (error) {
      setMessage('Logout failed.');
      console.error('Logout error:', error);
    }
  };

  return (
    <div className="app-container">
      <Header user={user} onLoginClick={() => setLoginModalOpen(true)} handleLogout={handleLogout} />
      <main className="main-content">
        {message && <p className="message">{message}</p>}
        <Routes>
          <Route path="/" element={<Dashboard user={user} />} />
          <Route path="/tournaments/:id" element={<TournamentDetail user={user} />} />
          <Route path="/tournaments/all" element={<AllTournaments />} />
          <Route path="/leaderboard" element={<OverallLeaderboard />} />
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
        <LoginModal onLoginSuccess={onLoginSuccess} onClose={() => setLoginModalOpen(false)} />
      )}
      <Footer />
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <AppContent />
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;
