const express = require('express');
const router = express.Router();
const { getDb } = require('../config/db');
const { ensureAdmin, ensureAuthenticated } = require('../middleware/auth');

// Helper to format JS Date to MySQL DATETIME format
const formatDateTimeForMySQL = (date) => {
    if (!date) return null;
    // Converts to 'YYYY-MM-DD HH:MM:SS'
    return new Date(date).toISOString().slice(0, 19).replace('T', ' ');
};

// GET /api/tournaments - for a list of all tournaments with participant counts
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

        const formattedStartDate = formatDateTimeForMySQL(startDate);
        const formattedEndDate = formatDateTimeForMySQL(endDate);

        // Query for total count within the date range
        const countQuery = `SELECT COUNT(*) as totalCount FROM tournaments WHERE starts_at BETWEEN ? AND ?`;
        const [countRows] = await db.execute(countQuery, [formattedStartDate, formattedEndDate]);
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
        const [tournaments] = await db.execute(dataQuery, [formattedStartDate, formattedEndDate]);

        res.json({ tournaments, pagination: { currentPage: pageNum, totalPages, totalCount } });
    } catch (error) {
        console.error('Failed to fetch tournament archive:', error);
        res.status(500).json({ message: 'Error fetching tournament archive' });
    }
});

// GET /api/tournaments/:id - for a single tournament's details
router.get('/tournaments/:id', async (req, res) => {
    const { id } = req.params;
    const db = getDb();
    try {
        const [tournamentRows] = await db.execute('SELECT * FROM tournaments WHERE id = ?', [id]);
        if (tournamentRows.length === 0) {
            return res.status(404).json({ message: 'Tournament not found.' });
        }
        const tournament = tournamentRows[0];
        const [participantRows] = await db.execute(`SELECT u.id, u.name, u.username FROM tournament_participants tp JOIN users u ON tp.user_id = u.id WHERE tp.tournament_id = ? ORDER BY u.name`, [id]);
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

// POST /api/tournaments/:id/generate-bracket - generates a single-elimination bracket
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

        // 1. Shuffle participants for random seeding
        let participantIds = participants.map(p => p.user_id);
        for (let i = participantIds.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [participantIds[i], participantIds[j]] = [participantIds[j], participantIds[i]];
        }

        // 2. Calculate bracket dimensions
        const numParticipants = participantIds.length;
        const bracketSize = 2 ** Math.ceil(Math.log2(numParticipants));
        const numRounds = Math.log2(bracketSize);
        const numByes = bracketSize - numParticipants;

        // 3. Create all match "shells" with placeholders for the entire tournament
        const matchesByRound = {};
        for (let round = 1; round <= numRounds; round++) {
            const matchesInThisRound = bracketSize / (2 ** round);
            matchesByRound[round] = [];
            for (let matchNum = 1; matchNum <= matchesInThisRound; matchNum++) {
                let p1_placeholder = null;
                let p2_placeholder = null;

                if (round > 1) {
                    const prevMatch1Num = (matchNum * 2) - 1;
                    const prevMatch2Num = matchNum * 2;
                    p1_placeholder = `Winner of R${round - 1}M${prevMatch1Num}`;
                    p2_placeholder = `Winner of R${round - 1}M${prevMatch2Num}`;
                }

                const [result] = await connection.execute(
                    'INSERT INTO matches (tournament_id, round_number, match_in_round, player1_placeholder, player2_placeholder, status) VALUES (?, ?, ?, ?, ?, ?)',
                    [id, round, matchNum, p1_placeholder, p2_placeholder, 'Pending']
                );
                matchesByRound[round].push({ id: result.insertId, round, matchNum });
            }
        }

        // 4. Generate a balanced bracket seeding order
        const getSeedOrder = (size) => {
            if (size < 2 || (size & (size - 1)) !== 0) throw new Error("Size must be a power of 2");
            let rounds = Math.log2(size);
            let s = [1, 2];
            for (let i = 1; i < rounds; i++) {
                let out = [];
                for (let j = 0; j < s.length; j++) {
                    out.push(s[j]);
                    out.push(2 * s.length + 1 - s[j]);
                }
                s = out;
            }
            return s;
        };

        // 5. Place participants and byes into a balanced bracket structure
        const seedOrder = getSeedOrder(bracketSize);
        const slots = new Array(bracketSize).fill(null);
        seedOrder.forEach((seed, index) => {
            if (seed <= participantIds.length) {
                // The shuffled participantIds array acts as our initial seed list (1, 2, 3, ...)
                slots[index] = participantIds[seed - 1];
            }
        });

        // 6. Populate Round 1 matches and process byes based on the balanced slots
        const round1Matches = matchesByRound[1];
        for (let i = 0; i < round1Matches.length; i++) {
            const match = round1Matches[i];
            const player1 = slots[i * 2];
            const player2 = slots[i * 2 + 1];

            if (player1 && player2) {
                // This is a real match between two players
                await connection.execute('UPDATE matches SET player1_id = ?, player2_id = ? WHERE id = ?', [player1, player2, match.id]);
            } else if (player1 && !player2) {
                // Player 1 gets a bye
                await connection.execute("UPDATE matches SET player1_id = ?, winner_id = ?, status = 'Complete' WHERE id = ?", [player1, player1, match.id]);
                // Advance the bye player to their spot in round 2
                if (numRounds > 1) {
                    const nextRoundMatchNum = Math.ceil(match.matchNum / 2);
                    const playerPosition = (match.matchNum % 2 === 1) ? 'player1_id' : 'player2_id';
                    const nextMatch = matchesByRound[2].find(m => m.matchNum === nextRoundMatchNum);
                    await connection.execute(`UPDATE matches SET ${playerPosition} = ? WHERE id = ?`, [player1, nextMatch.id]);
                }
            } else if (!player1 && player2) {
                // Player 2 gets a bye (should not happen with this seeding, but handled for safety)
                await connection.execute("UPDATE matches SET player1_id = ?, winner_id = ?, status = 'Complete' WHERE id = ?", [player2, player2, match.id]);
                 // Advance the bye player to their spot in round 2
                if (numRounds > 1) {
                    const nextRoundMatchNum = Math.ceil(match.matchNum / 2);
                    const playerPosition = (match.matchNum % 2 === 1) ? 'player1_id' : 'player2_id';
                    const nextMatch = matchesByRound[2].find(m => m.matchNum === nextRoundMatchNum);
                    await connection.execute(`UPDATE matches SET ${playerPosition} = ? WHERE id = ?`, [player2, nextMatch.id]);
                }
            }
        }

        // 7. Update tournament status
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
            return res.status(400).json({ message: 'Cannot reset bracket once a winner has been declared for any match.' });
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
        cool_off_minutes,
        blackout_times
    } = req.body;
    const db = getDb();

    if (!name || !game || !starts_at) {
        return res.status(400).json({ message: 'Missing required fields: name, game, and starts_at are required.' });
    }

    const formattedStartsAt = formatDateTimeForMySQL(starts_at);
    const formattedEnrollmentEndsAt = formatDateTimeForMySQL(enrollment_ends_at);

    try {
        const [result] = await db.execute(
            'INSERT INTO tournaments (name, game, enrollment, max_participants, enrollment_ends_at, starts_at, match_time_minutes, cool_off_minutes, blackout_times, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [name, game, enrollment || 'Open', max_participants || null, formattedEnrollmentEndsAt, formattedStartsAt, match_time_minutes || 15, cool_off_minutes || 5, blackout_times ? JSON.stringify(blackout_times) : null, 'Upcoming']
        );

        const [rows] = await db.execute('SELECT * FROM tournaments WHERE id = ?', [result.insertId]);
        res.status(201).json(rows[0]);
    } catch (error) {
        console.error('Failed to create tournament:', error);
        res.status(500).json({ message: 'Error creating tournament' });
    }
});

// Update an existing tournament (Admins only)
router.put('/tournaments/:id', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    const {
        name,
        game,
        max_participants,
        enrollment_ends_at,
        starts_at,
        match_time_minutes,
        cool_off_minutes,
        blackout_times
    } = req.body;
    const db = getDb();

    const formattedStartsAt = formatDateTimeForMySQL(starts_at);
    const formattedEnrollmentEndsAt = formatDateTimeForMySQL(enrollment_ends_at);

    try {
        await db.execute(
            `UPDATE tournaments SET 
                name = ?, 
                game = ?, 
                max_participants = ?, 
                enrollment_ends_at = ?, 
                starts_at = ?, 
                match_time_minutes = ?, 
                cool_off_minutes = ?,
                blackout_times = ?
            WHERE id = ?`,
            [name, game, max_participants, formattedEnrollmentEndsAt, formattedStartsAt, match_time_minutes, cool_off_minutes, blackout_times ? JSON.stringify(blackout_times) : null, id]
        );
        const [rows] = await db.execute('SELECT * FROM tournaments WHERE id = ?', [id]);
        res.json(rows[0]);
    } catch (error) {
        console.error(`Failed to update tournament ${id}:`, error);
        res.status(500).json({ message: 'Error updating tournament' });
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
        const [tournamentRows] = await db.execute('SELECT status FROM tournaments WHERE id = ?', [id]);
        if (tournamentRows.length === 0) {
            return res.status(404).json({ message: 'Tournament not found.' });
        }
        if (tournamentRows[0].status !== 'Upcoming') {
            return res.status(400).json({ message: 'Can only change enrollment status for upcoming tournaments.' });
        }

        await db.execute('UPDATE tournaments SET enrollment = ? WHERE id = ?', [enrollment, id]);

        const [updatedTournamentRows] = await db.execute('SELECT * FROM tournaments WHERE id = ?', [id]);
        res.json(updatedTournamentRows[0]);
    } catch (error) {
        console.error(`Failed to update enrollment for tournament ${id}:`, error);
        res.status(500).json({ message: 'Error updating enrollment status.' });
    }
});

// Generate a schedule for a tournament's matches
router.post('/tournaments/:id/schedule', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    const db = getDb();
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [tournamentRows] = await connection.execute('SELECT starts_at, match_time_minutes, cool_off_minutes, blackout_times FROM tournaments WHERE id = ?', [id]);
        if (tournamentRows.length === 0) {
            throw new Error('Tournament not found.');
        }
        const tournament = tournamentRows[0];

        const [matches] = await connection.execute('SELECT id FROM matches WHERE tournament_id = ? AND status = "Pending" AND scheduled_start_time IS NULL ORDER BY round_number, match_in_round', [id]);

        if (matches.length === 0) {
            await connection.commit();
            return res.status(200).json({ message: 'No pending, unscheduled matches to schedule.' });
        }

        const now = new Date();
        const tournamentStart = new Date(tournament.starts_at);
        let currentTime = now > tournamentStart ? now : tournamentStart;

        const blackoutPeriods = (tournament.blackout_times || []).map(p => ({
            start: new Date(p.start),
            end: new Date(p.end)
        }));

        for (const match of matches) {
            // Find the next available time slot, skipping over blackout periods
            while (true) {
                let inBlackout = false;
                for (const period of blackoutPeriods) {
                    if (currentTime >= period.start && currentTime < period.end) {
                        currentTime = new Date(period.end); // Jump to the end of the blackout period
                        inBlackout = true;
                        break; // Restart the check with the new time
                    }
                }
                if (!inBlackout) {
                    break; // Found a valid time slot
                }
            }

            const scheduledStartTime = new Date(currentTime);
            const scheduledEndTime = new Date(scheduledStartTime.getTime() + tournament.match_time_minutes * 60000);

            await connection.execute(
                'UPDATE matches SET scheduled_start_time = ?, scheduled_end_time = ? WHERE id = ?',
                [scheduledStartTime, scheduledEndTime, match.id]
            );

            // Set the start time for the next match after the cool-off period
            currentTime = new Date(scheduledEndTime.getTime() + tournament.cool_off_minutes * 60000);
        }

        await connection.commit();

        const [updatedMatches] = await connection.execute(`SELECT m.*, p1.name as player1_name, p2.name as player2_name FROM matches m LEFT JOIN users p1 ON m.player1_id = p1.id LEFT JOIN users p2 ON m.player2_id = p2.id WHERE m.tournament_id = ? ORDER BY m.round_number, m.match_in_round`, [id]);
        res.json(updatedMatches);

    } catch (error) {
        await connection.rollback();
        console.error(`Failed to generate schedule for tournament ${id}:`, error);
        res.status(500).json({ message: 'Error generating schedule.' });
    } finally {
        connection.release();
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
        
        // 1. Fetch current match details
        const [matchDetailsRows] = await connection.execute('SELECT * FROM matches WHERE id = ?', [matchId]);
        if (matchDetailsRows.length === 0) throw new Error('Match not found.');
        const matchDetails = matchDetailsRows[0];
        const { tournament_id, round_number, match_in_round } = matchDetails;

        // Ensure the winner is one of the participants
        if (winnerId != matchDetails.player1_id && winnerId != matchDetails.player2_id) {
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

        const [matchRows] = await connection.execute('SELECT * FROM matches WHERE id = ?', [matchId]);
        if (matchRows.length === 0) {
            return res.status(404).json({ message: 'Match not found.' });
        }
        const { tournament_id, round_number, match_in_round, winner_id } = matchRows[0];
        
        if (!winner_id) {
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
                u.username,
                SUM(CASE WHEN m.status = 'Complete' AND m.player1_id IS NOT NULL AND m.player2_id IS NOT NULL THEN 1 ELSE 0 END) AS matches_played,
                SUM(CASE WHEN m.winner_id = u.id AND m.player1_id IS NOT NULL AND m.player2_id IS NOT NULL THEN 1 ELSE 0 END) AS matches_won
            FROM tournament_participants tp
            JOIN users u ON tp.user_id = u.id
            LEFT JOIN matches m ON m.tournament_id = tp.tournament_id AND (m.player1_id = u.id OR m.player2_id = u.id)
            WHERE tp.tournament_id = ?
            GROUP BY u.id, u.name, u.username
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
        const [tournamentRows] = await db.execute('SELECT enrollment FROM tournaments WHERE id = ?', [tournamentId]);

        if (tournamentRows.length === 0) {
            return res.status(404).json({ message: 'Tournament not found.' });
        }

        if (tournamentRows[0].enrollment !== 'Open') {
            return res.status(400).json({ message: 'Cannot remove participants after enrollment has closed.' });
        }

        const [result] = await db.execute('DELETE FROM tournament_participants WHERE user_id = ? AND tournament_id = ?', [userId, tournamentId]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Participant not found in this tournament.' });
        }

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

        res.status(201).json({ success: true, message: 'Successfully enrolled in tournament.' });
    } catch (error) {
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
        const [tournamentRows] = await db.execute('SELECT enrollment FROM tournaments WHERE id = ?', [tournamentId]);
        if (tournamentRows.length === 0) {
            return res.status(404).json({ message: 'Tournament not found.' });
        }
        if (tournamentRows[0].enrollment !== 'Open') {
            return res.status(400).json({ message: 'Enrollment is closed for this tournament.' });
        }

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
