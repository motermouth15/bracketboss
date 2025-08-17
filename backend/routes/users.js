const express = require('express');
const bcrypt = require('bcrypt');
const router = express.Router();
const { getDb } = require('../config/db');
const { ensureAdmin, ensureAuthenticated } = require('../middleware/auth');

/**
 * @route   GET /users/by-department/:department
 * @desc    Get all active users for a specific department (for login screen)
 * @access  Public
 */
router.get('/users/by-department/:department', async (req, res) => {
    const { department } = req.params;
    try {
        const pool = getDb();
        // Select only the fields needed by the frontend to avoid sending sensitive info.
        // Also, only return active users for the login list.
        const [rows] = await pool.execute(
            'SELECT id, username, name FROM users WHERE department = ? AND is_active = TRUE ORDER BY name ASC',
            [department]
        );
        res.json(rows);
    } catch (error) {
        console.error(`Failed to fetch users for department ${department}:`, error);
        res.status(500).json({ message: 'Error fetching users' });
    }
});

router.get('/me/enrollments', ensureAuthenticated, async (req, res) => {
    const db = getDb();
    try {
        const [rows] = await db.execute('SELECT tournament_id FROM tournament_participants WHERE user_id = ?', [req.user.id]);
        const enrollmentIds = rows.map(r => r.tournament_id);
        res.json(enrollmentIds);
    } catch (error) {
        console.error('Failed to fetch user enrollments:', error);
        res.status(500).json({ message: 'Error fetching enrollments' });
    }
});

router.put('/me/password', ensureAuthenticated, async (req, res) => {
    const { old_password, new_password } = req.body;
    const userId = req.user.id;
    const db = getDb();

    if (!new_password || new_password.length < 8) {
        return res.status(400).json({ message: 'New password must be at least 8 characters long.' });
    }

    try {
        const [userRows] = await db.execute('SELECT password FROM users WHERE id = ?', [userId]);
        const user = userRows[0];
        const hasPassword = !!user.password;

        if (hasPassword) {
            if (!old_password) return res.status(400).json({ message: 'Old password is required.' });
            const match = await bcrypt.compare(old_password, user.password);
            if (!match) return res.status(401).json({ message: 'Incorrect old password.' });
        }

        const hashedPassword = await bcrypt.hash(new_password, 10);
        await db.execute('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, userId]);
        res.json({ success: true, message: 'Password updated successfully.' });
    } catch (error) {
        console.error(`Failed to update password for user ${userId}:`, error);
        res.status(500).json({ message: 'Error updating password.' });
    }
});

router.get('/users', ensureAdmin, async (req, res) => {
    const db = getDb();
    try {
        const [users] = await db.execute('SELECT id, username, name, department, is_admin, is_active FROM users ORDER BY name');
        res.json(users);
    } catch (error) {
        console.error('Failed to fetch users:', error);
        res.status(500).json({ message: 'Error fetching users' });
    }
});

router.post('/users/bulk-create', ensureAdmin, async (req, res) => {
    const { usernames, department } = req.body;
    if (!usernames || !Array.isArray(usernames) || usernames.length === 0 || !department) {
        return res.status(400).json({ message: 'Usernames array and department are required.' });
    }
    const db = getDb();
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        for (const username of usernames) {
            await connection.execute(
                'INSERT INTO users (username, name, department, is_admin, is_active) VALUES (?, ?, ?, ?, ?)',
                [username, username, department, false, true]
            );
        }
        await connection.commit();
        res.status(201).json({ success: true, message: 'Users created successfully.' });
    } catch (error) {
        await connection.rollback();
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: `One or more usernames already exist.` });
        }
        console.error('Failed to bulk create users:', error);
        res.status(500).json({ message: 'Error creating users.' });
    } finally {
        connection.release();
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

    const db = getDb();
    try {
        const saltRounds = 10;
        const hashedPassword = await bcrypt.hash(password, saltRounds);
        const [result] = await db.execute(
            'UPDATE users SET password = ?, is_admin = TRUE WHERE id = ?',
            [hashedPassword, id]
        );
        if (result.affectedRows === 0) return res.status(404).json({ message: 'User not found.' });
        res.status(200).json({ message: 'User promoted to admin and password set successfully.' });
    } catch (error) {
        console.error(`Error setting password for user ${id}:`, error);
        res.status(500).json({ message: 'Server error while setting password.' });
    }
});

router.put('/users/:id', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    const { name, department } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0 || !department) {
        return res.status(400).json({ message: 'A valid name and department are required.' });
    }

    const pool = getDb();
    try {
        const [updateResult] = await pool.execute(
            'UPDATE users SET name = ?, department = ? WHERE id = ?',
            [name.trim(), department, id]
        );

        if (updateResult.affectedRows === 0) {
            return res.status(404).json({ message: 'User not found.' });
        }

        const [rows] = await pool.query('SELECT id, username, name, department, is_admin, is_active FROM users WHERE id = ?', [id]);
        res.json(rows[0]);
    } catch (error) {
        console.error(`Error updating user ${id}:`, error);
        res.status(500).json({ message: 'Error updating user.' });
    }
});

router.put('/users/:id/revoke-admin', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    const db = getDb();
    try {
        await db.execute('UPDATE users SET is_admin = FALSE, password = NULL WHERE id = ?', [id]);
        res.json({ success: true, message: 'Admin rights revoked.' });
    } catch (error) {
        console.error(`Failed to revoke admin for user ${id}:`, error);
        res.status(500).json({ message: 'Error revoking admin rights.' });
    }
});

router.put('/users/:id/:action(archive|unarchive)', ensureAdmin, async (req, res) => {
    const { id, action } = req.params;
    const is_active = action === 'unarchive';
    const db = getDb();
    try {
        await db.execute('UPDATE users SET is_active = ? WHERE id = ?', [is_active, id]);
        res.json({ success: true, message: `User ${action}d.` });
    } catch (error) {
        console.error(`Failed to ${action} user ${id}:`, error);
        res.status(500).json({ message: `Error ${action}ing user.` });
    }
});

router.delete('/users/:id', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    const db = getDb();
    try {
        await db.execute('DELETE FROM users WHERE id = ?', [id]);
        res.json({ success: true, message: 'User deleted permanently.' });
    } catch (error) {
        console.error(`Failed to delete user ${id}:`, error);
        res.status(500).json({ message: 'Error deleting user.' });
    }
});

module.exports = router;