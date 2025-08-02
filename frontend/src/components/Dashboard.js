import React, { useState, useEffect } from 'react';
import axios from 'axios';
import CreateTournamentModal from './CreateTournamentModal';
import { FaGamepad, FaUsers } from 'react-icons/fa';
import { Link } from 'react-router-dom';

const API_URL = '/api';

const StatusIndicator = ({ status, enrollment }) => {
  let indicatorClass = 'status-gray';
  let statusText = status;

  if (enrollment === 'Open') {
    indicatorClass = 'status-green';
    statusText = 'Enrollment Open';
  } else if (status === 'In-Progress') {
    indicatorClass = 'status-yellow';
  }

  return (
    <div className={`status-indicator ${indicatorClass}`}>
      <span className="status-dot"></span>
      <span>{statusText}</span>
    </div>
  );
};

const TournamentCard = ({ tournament, user, isEnrolled, onEnroll }) => {
  // Allow any logged-in user, including admins, to enroll.
  const canEnroll = user && tournament.enrollment === 'Open';

  return (
    <Link to={`/tournaments/${tournament.id}`} className="tournament-card-link">
      <div className="tournament-card">
        <div className="card-header">
          <h3>{tournament.name}</h3>
          <StatusIndicator status={tournament.status} enrollment={tournament.enrollment} />
        </div>
        <p className="card-detail"><FaGamepad className="detail-icon" /><span><strong>Game:</strong> {tournament.game}</span></p>
        <p className="card-detail"><FaUsers className="detail-icon" /><span><strong>Participants:</strong> {tournament.participant_count}</span></p>
        <p>Starts: {new Date(tournament.starts_at).toLocaleDateString()}</p>
        {canEnroll && (
          <div className="card-footer">
            {isEnrolled ? (
              <button className="enroll-button enrolled" disabled>Enrolled</button>
            ) : (
              <button className="enroll-button" onClick={(e) => { e.preventDefault(); onEnroll(tournament.id); }}>Enroll Now</button>
            )}
          </div>
        )}
      </div>
    </Link>
  );
};

const TournamentList = ({ title, tournaments, user, enrolledTournamentIds, onEnroll }) => {
  if (tournaments.length === 0) {
    return null; // Don't render the section if there are no tournaments
  }

  return (
    <section>
      <h2>{title}</h2>
      <div className="tournament-list">
        {tournaments.map(tournament => (
          <TournamentCard
            key={tournament.id}
            tournament={tournament}
            user={user}
            isEnrolled={enrolledTournamentIds.has(tournament.id)}
            onEnroll={onEnroll}
          />
        ))}
      </div>
    </section>
  );
};

const Dashboard = ({ user }) => {
  const [tournaments, setTournaments] = useState([]);
  const [enrolledTournamentIds, setEnrolledTournamentIds] = useState(new Set());
  const [isCreateModalOpen, setCreateModalOpen] = useState(false);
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

  // Filtering logic based on your requirements
  const oneMonthAgo = new Date();
  oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
  const oneMonthFromNow = new Date();
  oneMonthFromNow.setMonth(oneMonthFromNow.getMonth() + 1);

  const inProgress = tournaments.filter(t => t.status === 'In-Progress');
  const openForEnrollment = tournaments.filter(t => t.status !== 'In-Progress' && t.enrollment === 'Open');
  const upcomingScheduled = tournaments.filter(t => new Date(t.starts_at) > new Date() && new Date(t.starts_at) < oneMonthFromNow && t.status === 'Upcoming' && t.enrollment !== 'Open');
  const recentlyClosed = tournaments.filter(t => t.status === 'Finished' && new Date(t.starts_at) > oneMonthAgo);

  if (error) return <div className="message">{error}</div>;

  return (
    <div className="dashboard">
      <div className="dashboard-header">
        <h2>Tournaments</h2>
        {user && user.is_admin && (
          <button onClick={() => setCreateModalOpen(true)}>Create Tournament</button>
        )}
      </div>
      <TournamentList title="In Progress" tournaments={inProgress} user={user} enrolledTournamentIds={enrolledTournamentIds} onEnroll={handleEnroll} />
      <TournamentList title="Open For Enrollment" tournaments={openForEnrollment} user={user} enrolledTournamentIds={enrolledTournamentIds} onEnroll={handleEnroll} />
      <TournamentList title="Upcoming (Next 30 Days)" tournaments={upcomingScheduled} user={user} enrolledTournamentIds={enrolledTournamentIds} onEnroll={handleEnroll} />
      <TournamentList title="Recently Finished (Last 30 Days)" tournaments={recentlyClosed} user={user} enrolledTournamentIds={enrolledTournamentIds} onEnroll={handleEnroll} />

      {isCreateModalOpen && (
        <CreateTournamentModal onClose={() => setCreateModalOpen(false)} onTournamentCreated={handleTournamentCreated} />
      )}
    </div>
  );
};

export default Dashboard;