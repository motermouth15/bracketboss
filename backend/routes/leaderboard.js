const express = require('express');
const router = express.Router();
const { getDb } = require('../config/db');

/**
 * @route   GET /leaderboard/overall
 * @desc    Get overall and filtered leaderboard stats
 * @access  Public
 */
router.get('/overall', async (req, res) => {
    const {
        page = 1,
        limit = 10,
        startDate,
        endDate
    } = req.query;

    const offset = (page - 1) * limit;
    const pool = getDb();

    try {
        // --- Overall All-Time Stats ---

        // Corrected query for Most Prolific Winner (Tournaments Won)
        const mostProlificWinnerQuery = `
            WITH FinalRounds AS (
                SELECT 
                    tournament_id, 
                    MAX(round_number) as final_round
                FROM matches
                WHERE tournament_id IN (SELECT id FROM tournaments WHERE status = 'Finished')
                GROUP BY tournament_id
            ),
            TournamentWinners AS (
                SELECT 
                    m.winner_id
                FROM matches m
                JOIN FinalRounds fr ON m.tournament_id = fr.tournament_id AND m.round_number = fr.final_round
                WHERE m.winner_id IS NOT NULL
            )
            SELECT 
                u.name,
                COUNT(tw.winner_id) as wins
            FROM TournamentWinners tw
            JOIN users u ON tw.winner_id = u.id
            GROUP BY u.id, u.name
            ORDER BY wins DESC
            LIMIT 1;
        `;
        const [winnerRows] = await pool.query(mostProlificWinnerQuery);
        const most_prolific_winner = winnerRows.length > 0 ? winnerRows[0] : null;

        // Total tournaments
        // Corrected: Only count *Finished* tournaments for a more relevant stat.
        const [totalTournamentsRows] = await pool.query("SELECT COUNT(*) as count FROM tournaments WHERE status = 'Finished'");
        const total_tournaments = totalTournamentsRows[0].count;

        // Total players
        const [totalPlayersRows] = await pool.query('SELECT COUNT(*) as count FROM users WHERE is_active = TRUE');
        const total_players = totalPlayersRows[0].count;

        const overallStats = {
            most_prolific_winner,
            total_tournaments,
            total_players
        };

        // --- Filtered Stats ---
        const whereClauses = [];
        const params = [];
        if (startDate) {
            whereClauses.push('t.starts_at >= ?');
            params.push(startDate);
        }
        if (endDate) {
            // Include the entire end day
            whereClauses.push('t.starts_at <= ?');
            params.push(endDate + ' 23:59:59');
        }
        const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

        // Filtered Player Stats (Top Players by matches won in the date range)
        const playerStatsQuery = `
            SELECT
                u.id,
                u.name,
                -- Only count matches that had two actual players
                SUM(CASE WHEN m.player1_id IS NOT NULL AND m.player2_id IS NOT NULL THEN 1 ELSE 0 END) AS matches_played,
                SUM(CASE WHEN m.winner_id = u.id AND m.player1_id IS NOT NULL AND m.player2_id IS NOT NULL THEN 1 ELSE 0 END) AS matches_won,
                COALESCE((SUM(CASE WHEN m.winner_id = u.id AND m.player1_id IS NOT NULL AND m.player2_id IS NOT NULL THEN 1 ELSE 0 END) / NULLIF(SUM(CASE WHEN m.player1_id IS NOT NULL AND m.player2_id IS NOT NULL THEN 1 ELSE 0 END), 0)) * 100, 0) AS win_rate,
                -- Tournament Stats
                COUNT(DISTINCT t.id) AS tournaments_played,
                COUNT(DISTINCT CASE WHEN tw.winner_id IS NOT NULL THEN t.id END) AS tournaments_won,
                COALESCE((COUNT(DISTINCT CASE WHEN tw.winner_id IS NOT NULL THEN t.id END) / NULLIF(COUNT(DISTINCT t.id), 0)) * 100, 0) AS tournament_win_rate
            FROM users u
            JOIN tournament_participants tp ON u.id = tp.user_id
            JOIN tournaments t ON tp.tournament_id = t.id
            LEFT JOIN matches m ON (m.player1_id = u.id OR m.player2_id = u.id) AND m.tournament_id = t.id
            LEFT JOIN (
                SELECT m.winner_id, m.tournament_id
                FROM matches m
                JOIN (
                    SELECT tournament_id, MAX(round_number) as final_round
                    FROM matches
                    WHERE status = 'Complete'
                    GROUP BY tournament_id
                ) fr ON m.tournament_id = fr.tournament_id AND m.round_number = fr.final_round
                WHERE m.winner_id IS NOT NULL
            ) tw ON u.id = tw.winner_id AND t.id = tw.tournament_id
            ${whereSql}
            GROUP BY u.id, u.name
            ORDER BY tournaments_won DESC, matches_won DESC
            LIMIT ?
            OFFSET ?;
        `;
        const [playerStatsRows] = await pool.query(playerStatsQuery, [...params, parseInt(limit), parseInt(offset)]);

        const totalFilteredPlayersQuery = `
            SELECT COUNT(DISTINCT u.id) as count
            FROM users u
            JOIN tournament_participants tp ON u.id = tp.user_id
            JOIN tournaments t ON tp.tournament_id = t.id
            ${whereSql};
        `;
        const [totalPlayersCountRows] = await pool.query(totalFilteredPlayersQuery, params);
        const totalPlayersCount = totalPlayersCountRows[0].count;
        const totalPages = Math.ceil(totalPlayersCount / limit);

        const players = {
            data: playerStatsRows,
            pagination: {
                currentPage: parseInt(page),
                totalPages: totalPages,
                totalCount: totalPlayersCount
            }
        };

        // Filtered Game Stats
        const gameStatsQuery = `
            SELECT
                t.game,
                COUNT(t.id) AS tournament_count,
                (
                    SELECT u.name
                    FROM matches m
                    JOIN users u ON m.winner_id = u.id
                    -- Ensure top player is determined by wins against actual opponents, not byes
                    WHERE m.tournament_id IN (SELECT id FROM tournaments WHERE game = t.game) AND m.player1_id IS NOT NULL AND m.player2_id IS NOT NULL
                    GROUP BY m.winner_id
                    ORDER BY COUNT(m.winner_id) DESC
                    LIMIT 1
                ) AS top_player
            FROM tournaments t
            ${whereSql}
            GROUP BY t.game
            ORDER BY tournament_count DESC;
        `;
        const [gameStatsRows] = await pool.query(gameStatsQuery, params);

        res.json({
            overallStats,
            filteredStats: { players, games: gameStatsRows }
        });

    } catch (error) {
        console.error('Error fetching overall leaderboard:', error);
        res.status(500).json({ message: 'Server error while fetching leaderboard.' });
    }
});

module.exports = router;
