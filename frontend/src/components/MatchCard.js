import React from 'react';
import { FaUndo } from 'react-icons/fa';

const MatchCard = ({ match, user, onDeclareWinner, onResetWinner }) => {
    const canDeclareWinner = user && !!user.is_admin && match.status === 'Pending';
    const canReset = user && !!user.is_admin && match.status === 'Complete';

    const Player = ({ player, playerId }) => {
        if (!player) {
            return (
                <div className="player-slot bye">
                    <span>BYE</span>
                </div>
            );
        }
        return (
            <div className={`player-slot ${match.winner_id === playerId ? 'winner' : ''}`}>
                <span>{player}</span>
                {canDeclareWinner && (
                    <button
                        className="declare-winner-btn"
                        onClick={() => onDeclareWinner(match.id, playerId)}
                    >
                        Declare
                    </button>
                )}
            </div>
        );
    };

    return (
        <div className="match-card">
            <Player player={match.player1_name} playerId={match.player1_id} />
            <div className="vs-divider">VS</div>
            <Player player={match.player2_name} playerId={match.player2_id} />
            {canReset && (
                <div className="match-actions">
                    <button className="reset-match-btn" onClick={() => onResetWinner(match.id)}><FaUndo /> Reset</button>
                </div>
            )}
        </div>
    );
};

export default MatchCard;