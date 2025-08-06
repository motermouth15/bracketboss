const express = require('express');
const passport = require('passport');
const router = express.Router();
const { getDb } = require('../config/db');

router.post('/login', (req, res, next) => {
    passport.authenticate('local', (err, user, info) => {
        if (err) { return next(err); }
        if (!user) {
            return res.status(401).json({ success: false, message: info.message || 'Login failed' });
        }
        if (user) {
            return req.logIn(user, (err) => {
                if (err) { return next(err); }
                const { password, ...userToSend } = user;
                return res.json({ success: true, message: 'Admin login successful', user: userToSend });
            });
        }

        const useLdap = process.env.LDAP_URL;
        if (useLdap) {
            passport.authenticate('ldapauth', (err, ldapUser, info) => {
                if (err) { return next(err); }
                if (!ldapUser) { return res.status(401).json({ success: false, message: info.message || 'LDAP login failed' }); }
                req.logIn(ldapUser, (err) => {
                    if (err) { return next(err); }
                    return res.json({ success: true, message: 'LDAP login successful', user: req.user });
                });
            })(req, res, next);
        } else {
            return res.status(401).json({ success: false, message: info.message || 'Login failed' });
        }
    })(req, res, next);
});

router.post('/login/user-select', async (req, res, next) => {
    const { userId } = req.body;
    if (!userId) {
        return res.status(400).json({ success: false, message: 'User ID is required.' });
    }
    const db = getDb();
    try {
        const [rows] = await db.execute('SELECT * FROM users WHERE id = ?', [userId]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }
        const user = rows[0];
        if (user.is_admin) {
            return res.json({ success: true, passwordRequired: true, username: user.username });
        } else {
            req.logIn(user, (err) => {
                if (err) { return next(err); }
                const { password, ...userToSend } = user;
                return res.json({ success: true, passwordRequired: false, user: userToSend });
            });
        }
    } catch (err) {
        return next(err);
    }
});

router.post('/logout', (req, res, next) => {
    req.logout(function(err) {
        if (err) { return next(err); }
        req.session.destroy(() => {
            res.clearCookie('connect.sid');
            res.json({ success: true, message: 'Logout successful' });
        });
    });
});

router.get('/status', (req, res) => {
    if (req.isAuthenticated()) {
        res.json({ isAuthenticated: true, user: req.user });
    } else {
        res.json({ isAuthenticated: false, user: null });
    }
});

module.exports = router;

