import React from 'react';
import { Link } from 'react-router-dom';
import { FaGamepad, FaUsers } from 'react-icons/fa';
import './TournamentCard.css';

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

const TournamentCard = ({ tournament, user, isEnrolled, onEnroll, onUnenroll }) => {
  // Allow any logged-in user, including admins, to enroll.
  const isFull = tournament.max_participants !== null && tournament.participant_count >= tournament.max_participants;
  const canEnroll = user && tournament.enrollment === 'Open';

  return (
    <Link to={`/tournaments/${tournament.id}`} className="tournament-card-link">
      <div className="tournament-card">
            <div className="card-header">
                <h3>{tournament.name}</h3>
          <StatusIndicator status={tournament.status} enrollment={tournament.enrollment} />
            </div>
        <p className="card-detail"><FaGamepad className="detail-icon" /><span><strong>Game:</strong> {tournament.game}</span></p>
        <p className="card-detail"><FaUsers className="detail-icon" />
            <span>
                <strong>Participants:</strong> {tournament.participant_count}
                {tournament.max_participants && ` / ${tournament.max_participants}`}
            </span>
        </p>
        <p>Starts: {new Date(tournament.starts_at).toLocaleDateString()}</p>
        {canEnroll && (
          <div className="card-footer">
            {isEnrolled ? (
              <button className="enroll-button unenroll" onClick={(e) => { e.preventDefault(); onUnenroll(tournament.id); }}>Unenroll</button>
            ) : isFull ? (
              <button className="enroll-button full" disabled>Full</button>
            ) : (
              <button className="enroll-button" onClick={(e) => { e.preventDefault(); onEnroll(tournament.id); }}>Enroll Now</button>
            )}
          </div>
        )}
      </div>
    </Link>
  );
};

export default TournamentCard;