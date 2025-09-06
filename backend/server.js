// server.js

// --- Imports ---
const express = require('express');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const passport = require('passport');
const cors = require('cors');
const { connectWithRetry, getDb } = require('./config/db');
const configurePassport = require('./config/passport');

// --- Route Imports ---
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const tournamentRoutes = require('./routes/tournaments');
const leaderboardRoutes = require('./routes/leaderboard');
const departmentRoutes = require('./routes/departments');
const matchRoutes = require('./routes/matches');
const settingsRoutes = require('./routes/settings');

// --- Load Environment Variables ---
require('dotenv').config();

// --- App & Port Configuration ---
const app = express();
const PORT = process.env.PORT || 5000;

// --- Middleware ---
// Dynamically set the CORS origin based on the proxy port from the environment.
// For production, this should be the URL of your frontend application.
const allowedOrigin = process.env.CORS_ORIGIN || 'http://localhost:3000';

app.use(cors({
    origin: allowedOrigin, // Use the configured origin
    credentials: true
}));
app.use(express.json()); // For parsing application/json
app.use(express.urlencoded({ extended: true })); // For parsing application/x-www-form-urlencoded

// --- Trust Proxy ---
// Trust the first hop from the proxy (e.g., Nginx, Traefik)
app.set('trust proxy', 1);

// --- Server Initialization ---
const startServer = async () => {
    await connectWithRetry();

    const db = getDb();
    const sessionStore = new MySQLStore({
        // Options for the session store
        clearExpired: true,
        checkExpirationInterval: 900000, // How frequently expired sessions will be cleared; milliseconds.
        expiration: 86400000, // The maximum age of a valid session; milliseconds.
        createDatabaseTable: true, // If not found, create the sessions table
        schema: {
            tableName: 'sessions',
            columnNames: {
                session_id: 'session_id',
                expires: 'expires',
                data: 'data'
            }
        }
    }, db);

    // Session Middleware - MUST be configured before Passport and routes
    app.use(session({
        key: 'session_cookie_name',
        secret: process.env.SESSION_SECRET || 'a_less_secret_key_for_development',
        store: sessionStore,
        resave: false,
        saveUninitialized: false,
        // In a proxied environment, this should be true for production
        // 'trust proxy' must be set for this to work correctly over HTTP from the proxy
        cookie: { secure: process.env.NODE_ENV === 'production' }
    }));

    // Passport Middleware
    app.use(passport.initialize());
    app.use(passport.session());

    configurePassport();

    // --- Use Routes ---
    // Mount specific routes BEFORE more generic ones to ensure they are matched correctly.
    app.use('/api/departments', departmentRoutes);
    app.use('/api/matches', matchRoutes);
    app.use('/api/settings', settingsRoutes);

    app.use('/api', authRoutes);
    app.use('/api', userRoutes);
    app.use('/api/tournaments', tournamentRoutes);
    app.use('/api/leaderboard', leaderboardRoutes);

    // Add a status/healthcheck endpoint for Docker
    app.get('/api/status', (req, res) => {
        res.status(200).json({ status: 'ok' });
    });

    app.listen(PORT, () => {
        console.log(`Backend server is running on http://localhost:${PORT}`);
    });
};

startServer();
