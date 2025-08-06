const { getDb } = require('../config/db');

function ensureAuthenticated(req, res, next) {
    if (req.isAuthenticated()) {
        return next();
    }
    res.status(401).json({ message: 'You are not authenticated' });
}

function ensureAdmin(req, res, next) {
    if (req.isAuthenticated() && req.user.is_admin && req.user.is_active) {
        return next();
    }
    res.status(403).json({ message: 'Forbidden: Admins only' });
}

module.exports = { ensureAuthenticated, ensureAdmin };

