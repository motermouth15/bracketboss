const express = require('express');
const router = express.Router();
const { getDb } = require('../config/db');

// Helper to format JS Date to MySQL DATETIME format
const formatDateTimeForMySQL = (date) => {
    if (!date) return null;
    // Converts to 'YYYY-MM-DD HH:MM:SS'
    return new Date(date).toISOString().slice(0, 19).replace('T', ' ');
};

router.get('/leaderboard/overall', async (req, res) => {
    const db = getDb();
    try {
        const {
            startDate: startDateStr,
            endDate: endDateStr,
            page = 1,
            limit = 10
        } = req.query;

        // --- Filtered Stats ---
        const endDate = endDateStr ? new Date(endDateStr) : new Date();
        let startDate;
        if (startDateStr) {
            startDate = new Date(startDateStr);
        } else {
            startDate = new Date();
            startDate.setMonth(startDate.getMonth() - 3); // Default to last 3 months
        }

        const pageNum = parseInt(page, 10);
        const limitNum = parseInt(limit, 10);
        const offset = (pageNum - 1) * limitNum;

        const formattedStartDate = formatDateTimeForMySQL(startDate);
        const formattedEndDate = formatDateTimeForMySQL(endDate);

        // Player Stats (Paginated & Filtered)
        const playerStatsQuery = `
            SELECT u.id, u.name,
                SUM(CASE WHEN m.player1_id IS NOT NULL AND m.player2_id IS NOT NULL THEN 1 ELSE 0 END) AS matches_played,
                SUM(CASE WHEN m.winner_id = u.id AND m.player1_id IS NOT NULL AND m.player2_id IS NOT NULL THEN 1 ELSE 0 END) AS matches_won
            FROM users u
            JOIN matches m ON (u.id = m.player1_id OR u.id = m.player2_id)
            JOIN tournaments t ON m.tournament_id = t.id
            WHERE t.starts_at BETWEEN ? AND ? AND m.status = 'Complete'
            GROUP BY u.id, u.name
            HAVING matches_played > 0
            ORDER BY matches_won DESC, matches_played ASC, u.name ASC
            LIMIT ${limitNum} OFFSET ${offset};
        `;
        const [players] = await db.execute(playerStatsQuery, [formattedStartDate, formattedEndDate]);

        const playerCountQuery = `SELECT COUNT(DISTINCT u.id) as totalCount FROM users u JOIN matches m ON (u.id = m.player1_id OR u.id = m.player2_id) JOIN tournaments t ON m.tournament_id = t.id WHERE t.starts_at BETWEEN ? AND ? AND m.status = 'Complete' AND m.player1_id IS NOT NULL AND m.player2_id IS NOT NULL`;
        const [playerCountRows] = await db.execute(playerCountQuery, [formattedStartDate, formattedEndDate]);
        const totalPlayers = playerCountRows[0].totalCount;

        // Game Stats (Filtered)
        const gameStatsQuery = `
            SELECT
                t.game,
                COUNT(DISTINCT t.id) AS tournament_count,
                (SELECT u.name FROM matches m JOIN users u ON m.winner_id = u.id WHERE m.tournament_id IN (SELECT id FROM tournaments WHERE game = t.game) GROUP BY m.winner_id ORDER BY COUNT(*) DESC LIMIT 1) as top_player
            FROM tournaments t
            WHERE t.starts_at BETWEEN ? AND ?
            GROUP BY t.game
            ORDER BY tournament_count DESC;
        `;
        const [games] = await db.execute(gameStatsQuery, [formattedStartDate, formattedEndDate]);

        // --- Overall, All-Time Stats (Cached/Less Frequent) ---
        const overallStatsQuery = `
            SELECT
                (SELECT COUNT(*) FROM tournaments) as total_tournaments,
                (SELECT COUNT(*) FROM users WHERE is_active = TRUE) as total_players,
                (SELECT u.name FROM matches m JOIN users u ON m.winner_id = u.id GROUP BY u.id ORDER BY COUNT(*) DESC LIMIT 1) as most_prolific_winner;
        `;
        const [overallStatsRows] = await db.execute(overallStatsQuery);

        res.json({
            filteredStats: {
                players: {
                    data: players,
                    pagination: {
                        currentPage: pageNum,
                        totalPages: Math.ceil(totalPlayers / limitNum),
                        totalCount: totalPlayers
                    }
                },
                games: games
            },
            overallStats: overallStatsRows[0]
        });

    } catch (error) {
        console.error('Failed to fetch overall leaderboard:', error);
        res.status(500).json({ message: 'Error fetching overall leaderboard' });
    }
});

module.exports = router;