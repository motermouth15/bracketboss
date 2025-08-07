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

// --- Load Environment Variables ---
require('dotenv').config();

// --- App & Port Configuration ---
const app = express();
const PORT = process.env.PORT || 5000;

// --- Middleware ---
// Dynamically set the CORS origin based on the proxy port from the environment.
// The browser's origin will be the proxy's address (e.g., http://localhost),
// and the port is omitted for standard HTTP (80) and HTTPS (443) ports.
const proxyPort = process.env.PROXY_PORT || 80;
const allowedOrigin = (proxyPort == 80 || proxyPort == 443) ? 'http://localhost' : `http://localhost:${proxyPort}`;

app.use(cors({
    origin: allowedOrigin,
    credentials: true
}));
app.use(express.json()); // For parsing application/json
app.use(express.urlencoded({ extended: true })); // For parsing application/x-www-form-urlencoded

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
        cookie: { secure: false } // Set to true if you're using HTTPS
    }));

    // Passport Middleware
    app.use(passport.initialize());
    app.use(passport.session());

    configurePassport();

    // --- Use Routes ---
    app.use('/api', authRoutes);
    app.use('/api', userRoutes);
    app.use('/api', tournamentRoutes);
    app.use('/api', leaderboardRoutes);

    app.listen(PORT, () => {
        console.log(`Backend server is running on http://localhost:${PORT}`);
    });
};

startServer();
