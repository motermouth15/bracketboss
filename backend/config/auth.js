/**
 * Middleware to check if the user is an authenticated administrator.
 */
const isAdmin = (req, res, next) => {
    // Passport.js populates req.user and req.isAuthenticated()
    if (req.isAuthenticated() && req.user && req.user.is_admin) {
        return next(); // User is an admin, proceed to the next middleware/route handler
    }
    // If not authenticated or not an admin, send a Forbidden error
    res.status(403).json({ message: 'Forbidden: Administrator access required.' });
};

module.exports = { isAdmin };