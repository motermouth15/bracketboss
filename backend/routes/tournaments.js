const express = require('express');
const router = express.Router();
const { getDb } = require('../config/db');
const { ensureAdmin, ensureAuthenticated } = require('../middleware/auth');

router.get('/tournaments', async (req, res) => {
    const db = getDb();
    try {
        const query = `
            SELECT
                t.*,
                COUNT(tp.user_id) AS participant_count
            FROM tournaments t
            LEFT JOIN tournament_participants tp ON t.id = tp.tournament_id
            GROUP BY t.id
            ORDER BY t.starts_at DESC
        `;
        const [tournaments] = await db.execute(query);

        res.json(tournaments);
    } catch (error) {
        console.error('Failed to fetch tournaments:', error);
        res.status(500).json({ message: 'Error fetching tournaments' });
    }
});

// GET /api/tournaments/archive - for a paginated, filterable list of all tournaments
router.get('/tournaments/archive', async (req, res) => {
    const db = getDb();
    try {
        const {
            startDate: startDateStr,
            endDate: endDateStr,
            page = 1,
            limit = 15
        } = req.query;

        // Default to a 3-month range if no dates are provided
        const endDate = endDateStr ? new Date(endDateStr) : new Date();
        let startDate;
        if (startDateStr) {
            startDate = new Date(startDateStr);
        } else {
            startDate = new Date();
            startDate.setMonth(startDate.getMonth() - 3);
        }

        const pageNum = parseInt(page, 10);
        const limitNum = parseInt(limit, 10);
        const offset = (pageNum - 1) * limitNum;

        // Query for total count within the date range
        const countQuery = `SELECT COUNT(*) as totalCount FROM tournaments WHERE starts_at BETWEEN ? AND ?`;
        const [countRows] = await db.execute(countQuery, [startDate, endDate]);
        const totalCount = countRows[0].totalCount;
        const totalPages = Math.ceil(totalCount / limitNum);

        // Query for paginated data
        const dataQuery = `
            SELECT t.*, COUNT(tp.user_id) AS participant_count
            FROM tournaments t
            LEFT JOIN tournament_participants tp ON t.id = tp.tournament_id
            WHERE t.starts_at BETWEEN ? AND ?
            GROUP BY t.id
            ORDER BY t.starts_at DESC
            LIMIT ${limitNum} OFFSET ${offset}
        `;
        // The LIMIT/OFFSET values are now part of the string, so we only pass the date parameters.
        const [tournaments] = await db.execute(dataQuery, [startDate, endDate]);

        res.json({ tournaments, pagination: { currentPage: pageNum, totalPages, totalCount } });
    } catch (error) {
        console.error('Failed to fetch tournament archive:', error);
        res.status(500).json({ message: 'Error fetching tournament archive' });
    }
});

router.get('/tournaments/:id', async (req, res) => {
    
    const { id } = req.params;
    const db = getDb();
    try {
        const [tournamentRows] = await db.execute('SELECT * FROM tournaments WHERE id = ?', [id]);
        if (tournamentRows.length === 0) {
            return res.status(404).json({ message: 'Tournament not found.' });
        }
        const tournament = tournamentRows[0];
        const [participantRows] = await db.execute( `SELECT u.id, u.name, u.username FROM tournament_participants tp JOIN users u ON tp.user_id = u.id WHERE tp.tournament_id = ? ORDER BY u.name`, [id] );
        const [matchRows] = await db.execute(
            `SELECT m.*, p1.name as player1_name, p2.name as player2_name
             FROM matches m

             LEFT JOIN users p1 ON m.player1_id = p1.id
             LEFT JOIN users p2 ON m.player2_id = p2.id
             WHERE m.tournament_id = ?
             ORDER BY m.round_number, m.match_in_round`,
            [id]
        );
        res.json({ ...tournament, participants: participantRows, matches: matchRows });
    } catch (error) {
        
        console.error(`Failed to fetch details for tournament ${id}:`, error);
        res.status(500).json({ message: 'Error fetching tournament details' });
    }
});

router.post('/tournaments/:id/generate-bracket', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    const db = getDb();
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [existingMatches] = await connection.execute('SELECT COUNT(*) as count FROM matches WHERE tournament_id = ?', [id]);
        if (existingMatches[0].count > 0) {
            return res.status(400).json({ message: 'Bracket has already been generated.' });
        }
        const [participants] = await connection.execute('SELECT user_id FROM tournament_participants WHERE tournament_id = ?', [id]);
        if (participants.length < 2) {
            return res.status(400).json({ message: 'Not enough participants to generate a bracket.' });
        }
        let participantIds = participants.map(p => p.user_id);
        for (let i = participantIds.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));

            [participantIds[i], participantIds[j]] = [participantIds[j], participantIds[i]];
        }
        for (let i = 0; i < Math.floor(participantIds.length / 2); i++) {
            await connection.execute(
                'INSERT INTO matches (tournament_id, round_number, match_in_round, player1_id, player2_id) VALUES (?, ?, ?, ?, ?)',
                [id, 1, i + 1, participantIds[i*2], participantIds[i*2 + 1]]
            );
        }
        if (participantIds.length % 2 !== 0) {
            const byeUser = participantIds[participantIds.length - 1];
            await connection.execute(
                'INSERT INTO matches (tournament_id, round_number, match_in_round, player1_id, winner_id, status) VALUES (?, ?, ?, ?, ?, ?)',
                [id, 1, Math.ceil(participantIds.length / 2), byeUser, byeUser, 'Complete']
            );
        }
        // 6. Update tournament status
        await connection.execute("UPDATE tournaments SET status = 'In-Progress', enrollment = 'Closed' WHERE id = ?", [id]);

        await connection.commit();

        // After successfully generating, fetch the new matches to return to the client.
        const [newMatches] = await connection.execute(
            `SELECT m.*, p1.name as player1_name, p2.name as player2_name
             FROM matches m
             LEFT JOIN users p1 ON m.player1_id = p1.id
             LEFT JOIN users p2 ON m.player2_id = p2.id
             WHERE m.tournament_id = ?
             ORDER BY m.round_number, m.match_in_round`,
            [id]
        );
        res.status(201).json(newMatches);
    } catch (error) {
        await connection.rollback();
        console.error(`Failed to generate bracket for tournament ${id}:`, error);
        res.status(500).json({ message: 'Error generating bracket.' });
    } finally {
        connection.release();
    }
});

// Reset a tournament's bracket (delete all matches)
router.delete('/tournaments/:id/bracket', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    const db = getDb();
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        // 1. Check if any match has a winner declared.
        const [matchesWithWinners] = await connection.execute(
            'SELECT COUNT(*) as count FROM matches WHERE tournament_id = ? AND winner_id IS NOT NULL',
            [id]
        );

        if (matchesWithWinners[0].count > 0) {
            await connection.rollback();
            return res.status(400).json({ message: 'Cannot reset bracket once a winner has been declared.' });
        }

        // 2. Delete all matches for this tournament.
        await connection.execute('DELETE FROM matches WHERE tournament_id = ?', [id]);

        // 3. Reset tournament status and open enrollment.
        await connection.execute(
            "UPDATE tournaments SET status = 'Upcoming', enrollment = 'Open' WHERE id = ?",
            [id]
        );

        await connection.commit();

        // 4. Fetch the updated tournament object to send back.
        const [tournamentRows] = await db.execute('SELECT * FROM tournaments WHERE id = ?', [id]);
        res.json({ ...tournamentRows[0], participants: [], matches: [] });
    } catch (error) {
        await connection.rollback();
        console.error(`Failed to reset bracket for tournament ${id}:`, error);
        res.status(500).json({ message: 'Error resetting bracket.' });
    } finally {
        connection.release();
    }
});

// Create a new tournament (Admins only)
router.post('/tournaments', ensureAdmin, async (req, res) => {
    const {
        name,
        game,
        enrollment,
        max_participants,
        enrollment_ends_at,
        starts_at,
        match_time_minutes,
        cool_off_minutes
    } = req.body;
    const db = getDb();

    if (!name || !game || !starts_at) {
        return res.status(400).json({ message: 'Missing required fields: name, game, and starts_at are required.' });
    }

    try {
        const [result] = await db.execute(
            'INSERT INTO tournaments (name, game, enrollment, max_participants, enrollment_ends_at, starts_at, match_time_minutes, cool_off_minutes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [name, game, enrollment || 'Open', max_participants || null, enrollment_ends_at || null, starts_at, match_time_minutes || 15, cool_off_minutes || 5]
        );
        
        const [rows] = await db.execute('SELECT * FROM tournaments WHERE id = ?', [result.insertId]);
        res.status(201).json(rows[0]);
    } catch (error) {
        console.error('Failed to create tournament:', error);
        res.status(500).json({ message: 'Error creating tournament' });
    }
});

// Toggle enrollment status for a tournament
router.put('/tournaments/:id/enrollment', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    const { enrollment } = req.body;
    const db = getDb();

    if (!['Open', 'Closed'].includes(enrollment)) {
        return res.status(400).json({ message: 'Invalid enrollment status provided.' });
    }

    try {
        // You should only be able to change enrollment for upcoming tournaments
        const [tournamentRows] = await db.execute('SELECT status FROM tournaments WHERE id = ?', [id]);
        if (tournamentRows.length === 0) {
            return res.status(404).json({ message: 'Tournament not found.' });
        }
        if (tournamentRows[0].status !== 'Upcoming') {
            return res.status(400).json({ message: 'Can only change enrollment status for upcoming tournaments.' });
        }

        await db.execute('UPDATE tournaments SET enrollment = ? WHERE id = ?', [enrollment, id]);

        // Fetch the full updated tournament object to send back to the client
        const [updatedTournamentRows] = await db.execute('SELECT * FROM tournaments WHERE id = ?', [id]);
        res.json(updatedTournamentRows[0]);
    } catch (error) {
        console.error(`Failed to update enrollment for tournament ${id}:`, error);
        res.status(500).json({ message: 'Error updating enrollment status.' });
    }
});

// Declare a winner for a match
router.post('/matches/:id/winner', ensureAdmin, async (req, res) => {
    const matchId = req.params.id;
    const { winnerId } = req.body;
    const db = getDb();
    const connection = await db.getConnection();

    if (!winnerId) {
        connection.release();
        return res.status(400).json({ message: 'Winner ID is required.' });
    }

    try {
        await connection.beginTransaction();

        // 1. Update the current match
        await connection.execute(
            "UPDATE matches SET winner_id = ?, status = 'Complete' WHERE id = ?",
            [winnerId, matchId]
        );

        // 2. Get tournament and round info from the updated match
        const [currentMatchRows] = await connection.execute('SELECT tournament_id, round_number FROM matches WHERE id = ?', [matchId]);
        if (currentMatchRows.length === 0) {
            throw new Error('Match not found after update.');
        }
        const { tournament_id, round_number } = currentMatchRows[0];

        // 3. Check if the round is now complete
        const [pendingMatches] = await connection.execute(
            "SELECT COUNT(*) as count FROM matches WHERE tournament_id = ? AND round_number = ? AND status = 'Pending'",
            [tournament_id, round_number]
        );

        if (pendingMatches[0].count === 0) {
            // The round is complete, so we generate the next one
            const [winners] = await connection.execute('SELECT winner_id FROM matches WHERE tournament_id = ? AND round_number = ? ORDER BY match_in_round', [tournament_id, round_number]);
            const winnerIds = winners.map(w => w.winner_id);

            if (winnerIds.length === 1) {
                // This was the final match, tournament is over
                await connection.execute("UPDATE tournaments SET status = 'Finished' WHERE id = ?", [tournament_id]);
            } else if (winnerIds.length > 1) {
                // Generate the next round
                const nextRoundNumber = round_number + 1;
                for (let i = 0; i < Math.floor(winnerIds.length / 2); i++) {
                    await connection.execute('INSERT INTO matches (tournament_id, round_number, match_in_round, player1_id, player2_id) VALUES (?, ?, ?, ?, ?)', [tournament_id, nextRoundNumber, i + 1, winnerIds[i*2], winnerIds[i*2 + 1]]);
                }
                if (winnerIds.length % 2 !== 0) {
                    const byeUser = winnerIds[winnerIds.length - 1];
                    await connection.execute('INSERT INTO matches (tournament_id, round_number, match_in_round, player1_id, winner_id, status) VALUES (?, ?, ?, ?, ?, ?)', [tournament_id, nextRoundNumber, Math.ceil(winnerIds.length / 2), byeUser, byeUser, 'Complete']);
                }
            }
        }

        await connection.commit();

        // After updating, fetch the full list of matches to return to the client.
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
        await connection.rollback();
        console.error(`Failed to declare winner for match ${matchId}:`, error);
        res.status(500).json({ message: 'Error declaring winner.' });
    } finally {
        connection.release();
    }
});

// Reset a match winner
router.post('/matches/:id/reset', ensureAdmin, async (req, res) => {
    const matchId = req.params.id;
    const db = getDb();
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        // First, find the tournament ID for the match
        const [matchRows] = await connection.execute('SELECT tournament_id FROM matches WHERE id = ?', [matchId]);
        if (matchRows.length === 0) {
            await connection.rollback();
            connection.release();
            return res.status(404).json({ message: 'Match not found.' });
        }
        const { tournament_id } = matchRows[0];

        // Reset the winner and status
        await connection.execute(
            "UPDATE matches SET winner_id = NULL, status = 'Pending' WHERE id = ?",
            [matchId]
        );

        // Fetch and return the updated list of all matches for the tournament
        const [updatedMatches] = await connection.execute(`SELECT m.*, p1.name as player1_name, p2.name as player2_name FROM matches m LEFT JOIN users p1 ON m.player1_id = p1.id LEFT JOIN users p2 ON m.player2_id = p2.id WHERE m.tournament_id = ? ORDER BY m.round_number, m.match_in_round`, [tournament_id]);
        
        await connection.commit();
        res.json(updatedMatches);
    } catch (error) {
        await connection.rollback();
        console.error(`Failed to reset match ${matchId}:`, error);
        res.status(500).json({ message: 'Error resetting match.' });
    } finally {
        connection.release();
    }
});

// Get leaderboard for a single tournament
router.get('/tournaments/:id/leaderboard', async (req, res) => {
    const { id } = req.params;
    const db = getDb();
    try {
        const query = `
            SELECT 
                u.id,
                u.name,
                SUM(CASE WHEN m.status = 'Complete' THEN 1 ELSE 0 END) AS matches_played,
                SUM(CASE WHEN m.winner_id = u.id THEN 1 ELSE 0 END) AS matches_won
            FROM tournament_participants tp
            JOIN users u ON tp.user_id = u.id
            LEFT JOIN matches m ON m.tournament_id = tp.tournament_id AND (m.player1_id = u.id OR m.player2_id = u.id)
            WHERE tp.tournament_id = ?
            GROUP BY u.id, u.name
            ORDER BY matches_won DESC, matches_played ASC, u.name ASC;
        `;
        const [leaderboard] = await db.execute(query, [id]);
        res.json(leaderboard);
    } catch (error) {
        console.error(`Failed to fetch leaderboard for tournament ${id}:`, error);
        res.status(500).json({ message: 'Error fetching leaderboard' });
    }
});

// GET eligible users for a tournament (Admin only)
router.get('/tournaments/:id/eligible-users', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    const db = getDb();
    try {
        const query = `
            SELECT id, name, username 
            FROM users 
            WHERE is_active = TRUE AND id NOT IN (
                SELECT user_id FROM tournament_participants WHERE tournament_id = ?
            )
            ORDER BY name ASC
        `;
        const [users] = await db.execute(query, [id]);
        res.json(users);
    } catch (error) {
        console.error(`Failed to fetch eligible users for tournament ${id}:`, error);
        res.status(500).json({ message: 'Error fetching eligible users' });
    }
});

// Enroll a specific user into a tournament (Admin only)
router.post('/tournaments/:id/admin-enroll', ensureAdmin, async (req, res) => {
    const tournamentId = req.params.id;
    const { userId } = req.body;
    const db = getDb();

    if (!userId) {
        return res.status(400).json({ message: 'User ID is required.' });
    }

    try {
        // 1. Check if the tournament exists, is open, and not full
        const [tournamentRows] = await db.execute(
            `SELECT t.enrollment, t.max_participants, COUNT(tp.user_id) as participant_count 
             FROM tournaments t 
             LEFT JOIN tournament_participants tp ON t.id = tp.tournament_id 
             WHERE t.id = ? 
             GROUP BY t.id`, 
            [tournamentId]
        );

        if (tournamentRows.length === 0) {
            return res.status(404).json({ message: 'Tournament not found.' });
        }
        const tournament = tournamentRows[0];

        if (tournament.enrollment !== 'Open') {
            return res.status(400).json({ message: 'This tournament is not open for enrollment.' });
        }

        if (tournament.max_participants !== null && tournament.participant_count >= tournament.max_participants) {
            return res.status(409).json({ message: 'This tournament is full.' });
        }

        await db.execute('INSERT INTO tournament_participants (user_id, tournament_id) VALUES (?, ?)', [userId, tournamentId]);
        
        // 3. Fetch and return the updated participant list
        const [participantRows] = await db.execute(`SELECT u.id, u.name, u.username FROM tournament_participants tp JOIN users u ON tp.user_id = u.id WHERE tp.tournament_id = ? ORDER BY u.name`, [tournamentId]);
        res.status(201).json(participantRows);
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'This user is already enrolled in this tournament.' });
        console.error(`Admin failed to enroll user ${userId} in tournament ${tournamentId}:`, error);
        res.status(500).json({ message: 'Error enrolling user in tournament.' });
    }
});

// Remove a participant from a tournament (Admin only)
router.delete('/tournaments/:tournamentId/participants/:userId', ensureAdmin, async (req, res) => {
    const { tournamentId, userId } = req.params;
    const db = getDb();

    try {
        // 1. Check if the tournament exists, is open, and not full
        const [tournamentRows] = await db.execute(
            `SELECT t.enrollment, t.max_participants, COUNT(tp.user_id) as participant_count 
             FROM tournaments t 
             LEFT JOIN tournament_participants tp ON t.id = tp.tournament_id 
             WHERE t.id = ? 
             GROUP BY t.id`, 
            [tournamentId]
        );

        if (tournamentRows.length === 0) {
            return res.status(404).json({ message: 'Tournament not found.' });
        }
        const tournament = tournamentRows[0];

        if (tournament.enrollment !== 'Open') {
            return res.status(400).json({ message: 'Cannot remove participants after enrollment has closed.' });
        }

        if (tournament.max_participants !== null && tournament.participant_count >= tournament.max_participants) {
            return res.status(409).json({ message: 'This tournament is full.' });
        }
        const [result] = await db.execute('DELETE FROM tournament_participants WHERE user_id = ? AND tournament_id = ?', [userId, tournamentId]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Participant not found in this tournament.' });
        }

        // 3. Fetch and return the updated participant list
        const [participantRows] = await db.execute(`SELECT u.id, u.name, u.username FROM tournament_participants tp JOIN users u ON tp.user_id = u.id WHERE tp.tournament_id = ? ORDER BY u.name`, [tournamentId]);
        res.json(participantRows);

    } catch (error) {
        console.error(`Admin failed to remove user ${userId} from tournament ${tournamentId}:`, error);
        res.status(500).json({ message: 'Error removing participant from tournament.' });
    }
});

// Enroll in a tournament
router.post('/tournaments/:id/enroll', ensureAuthenticated, async (req, res) => {
    const tournamentId = req.params.id;
    const userId = req.user.id;
    const db = getDb();

    try {
        // 1. Check if the tournament exists and is open for enrollment
        const [tournamentRows] = await db.execute('SELECT enrollment FROM tournaments WHERE id = ?', [tournamentId]);
        if (tournamentRows.length === 0) {
            return res.status(404).json({ message: 'Tournament not found.' });
        }
        if (tournamentRows[0].enrollment !== 'Open') {
            return res.status(400).json({ message: 'This tournament is not open for enrollment.' });
        }

        // 2. Insert the enrollment
        await db.execute('INSERT INTO tournament_participants (user_id, tournament_id) VALUES (?, ?)', [userId, tournamentId]);
        
        res.status(201).json({ success: true, message: 'Successfully enrolled in tournament.' });
    } catch (error) {
        // Handle potential duplicate entry error
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'You are already enrolled in this tournament.' });
        }
        console.error(`Failed to enroll user ${userId} in tournament ${tournamentId}:`, error);
        res.status(500).json({ message: 'Error enrolling in tournament.' });
    }
});

// Unenroll from a tournament
router.delete('/tournaments/:id/enroll', ensureAuthenticated, async (req, res) => {
    const tournamentId = req.params.id;
    const userId = req.user.id;
    const db = getDb();

    try {
        // 1. Check if the tournament exists and is open for enrollment
        const [tournamentRows] = await db.execute('SELECT enrollment FROM tournaments WHERE id = ?', [tournamentId]);
        if (tournamentRows.length === 0) {
            return res.status(404).json({ message: 'Tournament not found.' });
        }
        if (tournamentRows[0].enrollment !== 'Open') {
            return res.status(400).json({ message: 'Enrollment is closed for this tournament.' });
        }

        // 2. Delete the enrollment
        const [result] = await db.execute('DELETE FROM tournament_participants WHERE user_id = ? AND tournament_id = ?', [userId, tournamentId]);
        
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'You are not enrolled in this tournament.' });
        }

        res.json({ success: true, message: 'Successfully unenrolled from tournament.' });
    } catch (error) {
        console.error(`Failed to unenroll user ${userId} from tournament ${tournamentId}:`, error);
        res.status(500).json({ message: 'Error unenrolling from tournament.' });
    }
});

module.exports = router;
