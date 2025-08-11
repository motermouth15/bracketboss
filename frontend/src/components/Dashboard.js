import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import CreateTournamentModal from './CreateTournamentModal';
import TournamentList from './TournamentList';
import OverallLeaderboard from './OverallLeaderboard';
import { Link } from 'react-router-dom';
import './Dashboard.css';

const API_URL = '/api';

const Dashboard = ({ user }) => {
  const [tournaments, setTournaments] = useState([]);
  const [enrolledTournamentIds, setEnrolledTournamentIds] = useState(new Set());
  const [isCreateModalOpen, setCreateModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('tournaments');
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchTournaments = async () => {
      try {
        const { data } = await axios.get(`${API_URL}/tournaments`);
        setTournaments(data);
      } catch (err) {
        console.error('Failed to fetch tournaments:', err);
        setError('Could not load tournaments. Please try again later.');
      }
    };

    const fetchEnrollments = async () => {
      if (user) { // Only fetch if user is logged in
        try {
          const { data } = await axios.get(`${API_URL}/me/enrollments`);
          setEnrolledTournamentIds(new Set(data));
        } catch (err) {
          console.error('Failed to fetch enrollments:', err);
          // Don't show a user-facing error for this, it's not critical
        }
      }
    };

    fetchTournaments();
    fetchEnrollments();
  }, [user]); // Rerun when user logs in or out

  const handleTournamentCreated = (newTournament) => {
    // Add the new tournament to the top of the list for immediate feedback
    setTournaments([newTournament, ...tournaments]);
    setCreateModalOpen(false);
  };

  const handleEnroll = async (tournamentId) => {
    try {
      await axios.post(`${API_URL}/tournaments/${tournamentId}/enroll`);
      setEnrolledTournamentIds(prevIds => new Set(prevIds).add(tournamentId));
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to enroll.');
    }
  };

  const handleUnenroll = async (tournamentId) => {
    try {
      await axios.delete(`${API_URL}/tournaments/${tournamentId}/enroll`);
      setEnrolledTournamentIds(prevIds => {
        const newIds = new Set(prevIds);
        newIds.delete(tournamentId);
        return newIds;
      });
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to unenroll.');
    }
  };

  // More performant filtering logic using useMemo to categorize tournaments in a single pass.
  const categorizedTournaments = useMemo(() => {
    const now = new Date();
    const oneMonthAgo = new Date(new Date().setMonth(now.getMonth() - 1));
    const oneMonthFromNow = new Date(new Date().setMonth(now.getMonth() + 1));

    const categories = {
      inProgress: [],
      openForEnrollment: [],
      upcomingScheduled: [],
      recentlyClosed: [],
    };

    for (const t of tournaments) {
      const startsAt = new Date(t.starts_at);
      if (t.status === 'In-Progress') {
        categories.inProgress.push(t);
      } else if (t.enrollment === 'Open') {
        categories.openForEnrollment.push(t);
      } else if (t.status === 'Upcoming' && startsAt > now && startsAt < oneMonthFromNow) {
        categories.upcomingScheduled.push(t);
      } else if (t.status === 'Finished' && startsAt > oneMonthAgo) {
        categories.recentlyClosed.push(t);
      }
    }
    return categories;
  }, [tournaments]);

  if (error) return <div className="message">{error}</div>;

  return (
    <div className="dashboard-container">
      <div className="dashboard-tabs">
        <button
          className={`tab-button ${activeTab === 'tournaments' ? 'active' : ''}`}
          onClick={() => setActiveTab('tournaments')}
        >
          Tournaments
        </button>
        <button
          className={`tab-button ${activeTab === 'leaderboard' ? 'active' : ''}`}
          onClick={() => setActiveTab('leaderboard')}
        >
          Leaderboard
        </button>
      </div>

      {activeTab === 'tournaments' && (
        <>
          <div className="dashboard-actions">
            <Link to="/tournaments/all" className="view-all-link">View All</Link>
            {user && user.is_admin ? (
              <button onClick={() => setCreateModalOpen(true)}>Create Tournament</button>
            ) : null}
          </div>
          <TournamentList title="In Progress" tournaments={categorizedTournaments.inProgress} user={user} enrolledTournamentIds={enrolledTournamentIds} onEnroll={handleEnroll} onUnenroll={handleUnenroll} />
          <TournamentList title="Open For Enrollment" tournaments={categorizedTournaments.openForEnrollment} user={user} enrolledTournamentIds={enrolledTournamentIds} onEnroll={handleEnroll} onUnenroll={handleUnenroll} />
          <TournamentList title="Upcoming (Next 30 Days)" tournaments={categorizedTournaments.upcomingScheduled} user={user} enrolledTournamentIds={enrolledTournamentIds} onEnroll={handleEnroll} onUnenroll={handleUnenroll} />
          <TournamentList title="Recently Finished (Last 30 Days)" tournaments={categorizedTournaments.recentlyClosed} user={user} enrolledTournamentIds={enrolledTournamentIds} onEnroll={handleEnroll} onUnenroll={handleUnenroll} />
        </>
      )}

      {activeTab === 'leaderboard' && <OverallLeaderboard />}
      
      {isCreateModalOpen && (
        <CreateTournamentModal onClose={() => setCreateModalOpen(false)} onTournamentCreated={handleTournamentCreated} />
      )}
    </div>
  );
};

export default Dashboard;