const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const { getDb } = require('../config/db');
const { ensureAdmin } = require('../middleware/auth');

/**
 * @route   GET /users
 * @desc    Get all users
 * @access  Private (Admin)
 */
router.get('/users', async (req, res) => {
    try {
        const pool = getDb();
        const [users] = await pool.query('SELECT id, username, name, department, is_admin, is_active FROM users ORDER BY name ASC');
        res.json(users);
    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ message: 'Server error while fetching users.' });
    }
});

/**
 * @route   POST /users/bulk-create
 * @desc    Create multiple users from a list of usernames
 * @access  Private (Admin)
 */
router.post('/users/bulk-create', async (req, res) => {
    const { usernames, department } = req.body;
    if (!usernames || !Array.isArray(usernames) || usernames.length === 0 || !department) {
        return res.status(400).json({ message: 'Usernames array and department are required.' });
    }

    const pool = getDb();
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        // For each username, create a user with the username as the default name.
        const values = usernames.map(username => [username, username, department]);
        const sql = 'INSERT IGNORE INTO users (username, name, department) VALUES ?';
        await connection.query(sql, [values]);
        await connection.commit();
        res.status(201).json({ message: 'Users created successfully.' });
    } catch (error) {
        await connection.rollback();
        console.error('Error bulk creating users:', error);
        res.status(500).json({ message: 'Server error during bulk user creation.' });
    } finally {
        connection.release();
    }
});

/**
 * @route   PUT /users/:id
 * @desc    Rename a user
 * @access  Private (Admin)
 */
router.put('/users/:id', async (req, res) => {
    const { id } = req.params;
    const { name } = req.body;
    if (!name || !name.trim()) {
        return res.status(400).json({ message: 'New name is required.' });
    }
    try {
        const pool = getDb();
        const [result] = await pool.execute(
            'UPDATE users SET name = ? WHERE id = ?',
            [name.trim(), id]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'User not found.' });
        }
        // Return the updated user object
        const [rows] = await pool.query('SELECT id, username, name, department, is_admin, is_active FROM users WHERE id = ?', [id]);
        res.json(rows[0]);
    } catch (error) {
        console.error('Error renaming user:', error);
        res.status(500).json({ message: 'Server error while renaming user.' });
    }
});

/**
 * @route   PUT /users/:id/set-password
 * @desc    Set a user's password and promote them to admin
 * @access  Private (Admin)
 */
router.put('/users/:id/set-password', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    const { password } = req.body;

    if (!password || password.length < 8) {
        return res.status(400).json({ message: 'Password must be at least 8 characters long.' });
    }

    try {
        const pool = getDb();
        const saltRounds = 10;
        const hashedPassword = await bcrypt.hash(password, saltRounds);

        const [result] = await pool.execute(
            'UPDATE users SET password = ?, is_admin = TRUE WHERE id = ?',
            [hashedPassword, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'User not found.' });
        }

        res.status(200).json({ message: 'User promoted to admin and password set successfully.' });
    } catch (error) {
        console.error('Error setting user password:', error);
        res.status(500).json({ message: 'Server error while setting password.' });
    }
});

/**
 * @route   PUT /users/:id/revoke-admin
 * @desc    Revoke admin rights from a user
 * @access  Private (Admin)
 */
router.put('/users/:id/revoke-admin', async (req, res) => {
    const { id } = req.params;
    try {
        const pool = getDb();
        // Also clear the password when demoting for security
        const [result] = await pool.execute(
            'UPDATE users SET is_admin = FALSE, password = NULL WHERE id = ?',
            [id]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'User not found.' });
        }
        res.status(200).json({ message: 'Admin rights revoked successfully.' });
    } catch (error) {
        console.error('Error revoking admin rights:', error);
        res.status(500).json({ message: 'Server error while revoking admin rights.' });
    }
});

/**
 * @route   PUT /users/:id/:action(archive|unarchive)
 * @desc    Archive or unarchive a user
 * @access  Private (Admin)
 */
router.put('/users/:id/:action(archive|unarchive)', async (req, res) => {
    const { id, action } = req.params;
    const setActive = action === 'unarchive'; // true for unarchive, false for archive

    try {
        const pool = getDb();
        const [result] = await pool.execute('UPDATE users SET is_active = ? WHERE id = ?', [setActive, id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'User not found.' });
        }
        res.status(200).json({ message: `User ${action}d successfully.` });
    } catch (error) {
        console.error(`Error ${action}ing user:`, error);
        res.status(500).json({ message: `Server error while ${action}ing user.` });
    }
});

/**
 * @route   DELETE /users/:id
 * @desc    Delete a user
 * @access  Private (Admin)
 */
router.delete('/users/:id', async (req, res) => {
    const { id } = req.params;
    try {
        const pool = getDb();
        const [result] = await pool.execute('DELETE FROM users WHERE id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'User not found.' });
        }
        res.status(200).json({ message: 'User deleted successfully.' });
    } catch (error) {
        console.error('Error deleting user:', error);
        res.status(500).json({ message: 'Server error while deleting user.' });
    }
});

module.exports = router;

