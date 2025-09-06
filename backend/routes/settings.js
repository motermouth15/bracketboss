const express = require('express');
const router = express.Router();
const { getDb } = require('../config/db');
const { ensureAdmin } = require('../middleware/auth');

/**
 * @route   GET /api/settings/theme
 * @desc    Get the current global theme
 * @access  Public
 */
router.get('/theme', async (req, res) => {
    try {
        const db = getDb();
        const [rows] = await db.execute("SELECT setting_value FROM settings WHERE setting_key = 'theme'");
        
        if (rows.length > 0) {
            res.json({ theme: rows[0].setting_value });
        } else {
            // Fallback in case the setting is missing from the database
            console.warn("Theme setting not found in database, falling back to 'default'.");
            res.json({ theme: 'default' });
        }
    } catch (err) {
        console.error('Error fetching theme setting:', err.message);
        res.status(500).send('Server Error');
    }
});

/**
 * @route   PUT /api/settings/theme
 * @desc    Update the global theme
 * @access  Admin
 */
router.put('/theme', ensureAdmin, async (req, res) => {
    const { theme } = req.body;
    const validThemes = ['default', 'dark', 'forest']; // Matches frontend themes

    if (!theme || !validThemes.includes(theme)) {
        return res.status(400).json({ message: 'Invalid theme provided.' });
    }

    try {
        const db = getDb();
        await db.execute("UPDATE settings SET setting_value = ? WHERE setting_key = 'theme'", [theme]);
        res.json({ message: 'Theme updated successfully.', theme: theme });
    } catch (err) {
        console.error('Error updating theme setting:', err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
