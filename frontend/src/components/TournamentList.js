import React from 'react';
import TournamentCard from './TournamentCard';

const TournamentList = ({ title, tournaments, user, enrolledTournamentIds, onEnroll, onUnenroll }) => {
  if (!tournaments || tournaments.length === 0) {
    // Render a message instead of nothing for a better user experience
    return (
      <section className="tournament-section">
        <h2>{title}</h2>
        <p className="no-tournaments-message">No tournaments in this category.</p>
      </section>
    );
  }

  return (
    <section className="tournament-section">
      <h2>{title}</h2>
      <div className="tournament-list">
        {tournaments.map(tournament => (
          <TournamentCard key={tournament.id} tournament={tournament} user={user} isEnrolled={enrolledTournamentIds.has(tournament.id)} onEnroll={onEnroll} onUnenroll={onUnenroll} />
        ))}
      </div>
    </section>
  );
};

export default TournamentList;