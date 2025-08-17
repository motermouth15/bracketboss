const express = require('express');
const router = express.Router();
const { getDb } = require('../config/db');
const { ensureAdmin } = require('../middleware/auth');

router.post('/:id/winner', ensureAdmin, async (req, res) => {
    const matchId = req.params.id;
    const { winnerId } = req.body;
    const db = getDb();
    let connection;

    try {
        connection = await db.getConnection();

        if (!winnerId) {
            return res.status(400).json({ message: 'Winner ID is required.' });
        }

        await connection.beginTransaction();
        
        // 1. Fetch current match details
        const [matchDetailsRows] = await connection.execute('SELECT * FROM matches WHERE id = ?', [matchId]);
        if (matchDetailsRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Match not found.' });
        }
        const matchDetails = matchDetailsRows[0];
        const { tournament_id, round_number, match_in_round } = matchDetails;

        // Ensure the winner is one of the participants
        if (winnerId != matchDetails.player1_id && winnerId != matchDetails.player2_id) {
            await connection.rollback();
            return res.status(400).json({ message: 'Winner must be a participant in the match.' });
        }

        // 2. Update the current match
        await connection.execute(
            "UPDATE matches SET winner_id = ?, status = 'Complete' WHERE id = ?",
            [winnerId, matchId]
        );

        // 3. Advance winner to the next round
        const [totalRoundsRows] = await connection.execute('SELECT MAX(round_number) as total_rounds FROM matches WHERE tournament_id = ?', [tournament_id]);
        const totalRounds = totalRoundsRows[0].total_rounds;

        if (round_number < totalRounds) {
            const nextRoundMatchNum = Math.ceil(match_in_round / 2);
            const playerPosition = (match_in_round % 2 === 1) ? 'player1_id' : 'player2_id';
            await connection.execute(
                `UPDATE matches SET ${playerPosition} = ? WHERE tournament_id = ? AND round_number = ? AND match_in_round = ?`,
                [winnerId, tournament_id, round_number + 1, nextRoundMatchNum]
            );
        } else {
            // This was the final match, tournament is over
            await connection.execute("UPDATE tournaments SET status = 'Finished' WHERE id = ?", [tournament_id]);
        }

        await connection.commit();

        const [updatedMatches] = await connection.execute(
            `SELECT m.*, p1.name as player1_name, p2.name as player2_name
             FROM matches m
             LEFT JOIN users p1 ON m.player1_id = p1.id
             LEFT JOIN users p2 ON m.player2_id = p2.id
             WHERE m.tournament_id = ?
             ORDER BY m.round_number, m.match_in_round`,
            [tournament_id]
        );
        res.json(updatedMatches);
    } catch (error) {
        if (connection) await connection.rollback();
        console.error(`Failed to declare winner for match ${matchId}:`, error);
        res.status(500).json({ message: 'Error declaring winner.' });
    } finally {
        if (connection) connection.release();
    }
});

// Reset a match winner
router.post('/:id/reset', ensureAdmin, async (req, res) => {
    const matchId = req.params.id;
    const db = getDb();
    let connection;

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [matchRows] = await connection.execute('SELECT * FROM matches WHERE id = ?', [matchId]);
        if (matchRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Match not found.' });
        }
        const { tournament_id, round_number, match_in_round, winner_id } = matchRows[0];
        
        if (!winner_id) {
            await connection.rollback();
            return res.status(400).json({ message: 'Match does not have a winner to reset.' });
        }

        // Reset the winner and status for the current match
        await connection.execute(
            "UPDATE matches SET winner_id = NULL, status = 'Pending' WHERE id = ?",
            [matchId]
        );

        // Also remove the advanced player from the next round's match
        const [totalRoundsRows] = await connection.execute('SELECT MAX(round_number) as total_rounds FROM matches WHERE tournament_id = ?', [tournament_id]);
        const totalRounds = totalRoundsRows[0].total_rounds;

        if (round_number < totalRounds) {
            const nextRoundMatchNum = Math.ceil(match_in_round / 2);
            const playerPosition = (match_in_round % 2 === 1) ? 'player1_id' : 'player2_id';
            await connection.execute(
                `UPDATE matches SET ${playerPosition} = NULL WHERE tournament_id = ? AND round_number = ? AND match_in_round = ? AND ${playerPosition} = ?`,
                [tournament_id, round_number + 1, nextRoundMatchNum, winner_id]
            );
        }
        
        // If the tournament was finished, revert its status
        await connection.execute("UPDATE tournaments SET status = 'In-Progress' WHERE id = ? AND status = 'Finished'", [tournament_id]);

        await connection.commit();
        
        const [updatedMatches] = await connection.execute(`SELECT m.*, p1.name as player1_name, p2.name as player2_name FROM matches m LEFT JOIN users p1 ON m.player1_id = p1.id LEFT JOIN users p2 ON m.player2_id = p2.id WHERE m.tournament_id = ? ORDER BY m.round_number, m.match_in_round`, [tournament_id]);
        res.json(updatedMatches);
    } catch (error) {
        if (connection) await connection.rollback();
        console.error(`Failed to reset match ${matchId}:`, error);
        res.status(500).json({ message: 'Error resetting match.' });
    } finally {
        if (connection) connection.release();
    }
});

module.exports = router;
