const express = require('express');
const bcrypt = require('bcrypt');
const router = express.Router();
const { getDb } = require('../config/db');
const { ensureAdmin, ensureAuthenticated } = require('../middleware/auth');

router.get('/departments', async (req, res) => {
    const db = getDb();
    try {
        const [rows] = await db.execute('SELECT DISTINCT department FROM users ORDER BY department');
        const departments = rows.map(r => r.department);
        res.json(departments);
    } catch (error) {
        console.error('Failed to fetch departments:', error);
        res.status(500).json({ message: 'Error fetching departments' });
    }
});

router.get('/users/by-department/:department', async (req, res) => {
    const db = getDb();
    try {
        const { department } = req.params;
        // Select only the fields needed by the frontend to avoid sending sensitive info
        const [rows] = await db.execute('SELECT id, username, name FROM users WHERE department = ? ORDER BY name', [department]);
        res.json(rows);
    } catch (error) {
        console.error(`Failed to fetch users for department ${req.params.department}:`, error);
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

router.put('/users/:id/promote', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    const { password } = req.body;
    if (!password) {
        return res.status(400).json({ message: 'A password is required to promote a user to admin.' });
    }
    const db = getDb();
    try {
        const saltRounds = 10;
        const hashedPassword = await bcrypt.hash(password, saltRounds);
        await db.execute('UPDATE users SET is_admin = TRUE, password = ? WHERE id = ?', [hashedPassword, id]);
        res.json({ success: true, message: 'User promoted to admin.' });
    } catch (error) {
        console.error(`Failed to promote user ${id}:`, error);
        res.status(500).json({ message: 'Error promoting user.' });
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
    const { name } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
        return res.status(400).json({ message: 'A valid name is required.' });
    }

    const db = getDb();
    try {
        await db.execute('UPDATE users SET name = ? WHERE id = ?', [name.trim(), id]);
        const [rows] = await db.execute('SELECT id, username, name, department, is_admin, is_active FROM users WHERE id = ?', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ message: 'User not found after update.' });
        }
        res.json(rows[0]);
    } catch (error) {
        console.error(`Failed to update name for user ${id}:`, error);
        res.status(500).json({ message: 'Error renaming user.' });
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

router.put('/departments/rename', ensureAdmin, async (req, res) => {
    const { oldName, newName } = req.body;

    if (!oldName || !newName || typeof oldName !== 'string' || typeof newName !== 'string' || oldName.trim().length === 0 || newName.trim().length === 0) {
        return res.status(400).json({ message: 'Both old and new department names are required.' });
    }

    const trimmedOldName = oldName.trim();
    const trimmedNewName = newName.trim();

    if (trimmedOldName.toLowerCase() === trimmedNewName.toLowerCase()) {
        // No change needed, but not an error.
        return res.json({ success: true, message: 'Department name is the same.' });
    }

    const db = getDb();
    try {
        // Check if the new department name already exists for another department
        const [existing] = await db.execute('SELECT 1 FROM users WHERE department = ? AND department != ? LIMIT 1', [trimmedNewName, trimmedOldName]);
        if (existing.length > 0) {
            return res.status(409).json({ message: `A department named '${trimmedNewName}' already exists.` });
        }

        // Update all users in the old department to the new department name
        const [updateResult] = await db.execute('UPDATE users SET department = ? WHERE department = ?', [trimmedNewName, trimmedOldName]);

        if (updateResult.affectedRows === 0) {
            return res.status(404).json({ message: `Department '${trimmedOldName}' not found.` });
        }

        res.json({ success: true, message: `Department '${trimmedOldName}' renamed to '${trimmedNewName}'.` });
    } catch (error) {
        console.error(`Failed to rename department from '${trimmedOldName}' to '${trimmedNewName}':`, error);
        res.status(500).json({ message: 'Error renaming department.' });
    }
});

module.exports = router;