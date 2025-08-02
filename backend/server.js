// server.js

// --- Imports ---
const express = require('express');
const session = require('express-session');
const passport = require('passport');
const LdapStrategy = require('passport-ldapauth');
const LocalStrategy = require('passport-local').Strategy;
const cors = require('cors');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');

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

// Session Middleware
app.use(session({
    secret: 'a very secret key for the tournament app', // Replace with a real secret in a .env file later
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false } // Set to true if you're using HTTPS
}));

// Passport Middleware
app.use(passport.initialize());
app.use(passport.session());

// --- Database Connection and Setup ---
let db;
const dbConfig = {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    authPlugins: {
        mysql_native_password: () => require('mysql2/lib/auth_plugins/mysql_native_password'),
    },
};

const setupDatabase = async () => {
    // 1. Create users table
    await db.execute(`
        CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(255) NOT NULL UNIQUE,
            password VARCHAR(255),
            name VARCHAR(255) NOT NULL,
            department VARCHAR(255) NOT NULL,
            is_admin BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);
    // Add the is_active column if it doesn't exist, for archiving users.
    // This check prevents errors on subsequent server starts.
    const [columns] = await db.execute(`
        SELECT COUNT(*) as count 
        FROM INFORMATION_SCHEMA.COLUMNS 
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'is_active'
    `, [process.env.DB_NAME]);

    if (columns[0].count === 0) {
        console.log("Adding 'is_active' column to users table...");
        await db.execute('ALTER TABLE users ADD COLUMN is_active BOOLEAN DEFAULT TRUE');
    }

    console.log('Users table checked/created.');

    // 2. Create a default admin user if specified in environment variables.
    // This user is created regardless of auth mode to ensure an admin always exists.
    if (process.env.ADMIN_USER && process.env.ADMIN_PASSWORD) {
        const adminUser = process.env.ADMIN_USER;
        const [rows] = await db.execute('SELECT COUNT(*) as count FROM users WHERE username = ?', [adminUser]);
        
        if (rows[0].count === 0) {
            console.log(`Admin user '${adminUser}' not found. Creating...`);
            const adminPass = process.env.ADMIN_PASSWORD;
            const saltRounds = 10;
            const hashedPassword = await bcrypt.hash(adminPass, saltRounds);
            
            await db.execute('INSERT INTO users (username, password, name, department, is_admin) VALUES (?, ?, ?, ?, ?)', [adminUser, hashedPassword, 'Administrator', 'IT', true]);
            console.log(`Default admin user '${adminUser}' created successfully.`);

            // Add some seed data for other users for demonstration
            // This bulk insert is more efficient than inserting one by one in a loop.
            // The IGNORE keyword prevents errors if a user already exists.
            const seedUsers = [
                ['john.doe', 'John Doe', 'Sales', null, false, true],
                ['jane.smith', 'Jane Smith', 'Sales', null, false, true],
                ['peter.jones', 'Peter Jones', 'Marketing', null, false, true],
            ];
            const sql = 'INSERT IGNORE INTO users (username, name, department, password, is_admin, is_active) VALUES ?';
            const [result] = await db.query(sql, [seedUsers]);
            if (result.affectedRows > 0) {
                console.log(`Created ${result.affectedRows} seed users.`);
            }

        } else {
            console.log(`Admin user '${adminUser}' already exists. Skipping creation.`);
        }
    }

    // 3. Create tournaments table
    await db.execute(`
        CREATE TABLE IF NOT EXISTS tournaments (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            game VARCHAR(255) NOT NULL,
            status VARCHAR(50) NOT NULL DEFAULT 'Upcoming', -- e.g., Upcoming, In-Progress, Finished
            enrollment VARCHAR(50) NOT NULL DEFAULT 'Open', -- e.g., Open, Closed
            enrollment_ends_at DATETIME,
            starts_at DATETIME NOT NULL,
            match_time_minutes INT DEFAULT 15,
            cool_off_minutes INT DEFAULT 5,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);
    console.log('Tournaments table checked/created.');

    // 4. Seed tournaments table if it's empty
    const [tournaments] = await db.execute('SELECT COUNT(*) as count FROM tournaments');
    if (tournaments[0].count === 0) {
        console.log('Seeding tournaments table...');
        const seedData = [
            { name: 'Super Smash Bros. Melee Weekly', game: 'Super Smash Bros. Melee', status: 'In-Progress', enrollment: 'Open', starts_at: new Date(), enrollment_ends_at: new Date() },
            { name: 'Mario Kart 8 Deluxe Grand Prix', game: 'Mario Kart 8', status: 'Upcoming', enrollment: 'Open', starts_at: new Date(Date.now() + 14 * 86400000), enrollment_ends_at: new Date(Date.now() + 13 * 86400000) },
            { name: 'Street Fighter 6 Local Throwdown', game: 'Street Fighter 6', status: 'Upcoming', enrollment: 'Closed', starts_at: new Date(Date.now() + 3 * 86400000), enrollment_ends_at: new Date() },
            { name: 'Annual Tekken 7 Championship', game: 'Tekken 7', status: 'Finished', enrollment: 'Closed', starts_at: new Date(Date.now() - 30 * 86400000), enrollment_ends_at: new Date(Date.now() - 37 * 86400000) },
            { name: 'Hearthstone Fireside Gathering', game: 'Hearthstone', status: 'Finished', enrollment: 'Closed', starts_at: new Date('2023-01-01'), enrollment_ends_at: new Date('2022-12-25') }
        ];

        for (const t of seedData) {
            await db.execute('INSERT INTO tournaments (name, game, status, enrollment, starts_at, enrollment_ends_at) VALUES (?, ?, ?, ?, ?, ?)', [t.name, t.game, t.status, t.enrollment, t.starts_at, t.enrollment_ends_at]);
        }
        console.log('Tournaments table seeded.');
    }

    // 5. Create tournament_participants table
    await db.execute(`
        CREATE TABLE IF NOT EXISTS tournament_participants (
            user_id INT NOT NULL,
            tournament_id INT NOT NULL,
            enrolled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (user_id, tournament_id),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE
        );
    `);
    console.log('Tournament participants table checked/created.');

    // 6. Create matches table
    await db.execute(`
        CREATE TABLE IF NOT EXISTS matches (
            id INT AUTO_INCREMENT PRIMARY KEY,
            tournament_id INT NOT NULL,
            round_number INT NOT NULL,
            match_in_round INT NOT NULL,
            player1_id INT,
            player2_id INT,
            winner_id INT,
            status VARCHAR(50) DEFAULT 'Pending',
            FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
            FOREIGN KEY (player1_id) REFERENCES users(id) ON DELETE SET NULL,
            FOREIGN KEY (player2_id) REFERENCES users(id) ON DELETE SET NULL,
            FOREIGN KEY (winner_id) REFERENCES users(id) ON DELETE SET NULL
        );
    `);
    console.log('Matches table checked/created.');
};

const connectWithRetry = async () => {
    let retries = 5;
    while (retries) {
        try {
            console.log('Attempting to create database connection pool...');
            db = await mysql.createPool(dbConfig);
            console.log('Connection pool created. Testing connection...');
            await db.execute('SELECT 1');
            console.log('Database connection successful!');
            await setupDatabase();
            return;
        } catch (err) {
            console.error('Database connection attempt failed:', err.message);
            retries -= 1;
            console.log(`Retries left: ${retries}`);
            if (retries === 0) {
                console.error('Could not connect to the database after multiple retries. Exiting.');
                process.exit(1);
            }
            await new Promise(res => setTimeout(res, 5000));
        }
    }
};


// --- Passport Configuration ---
const configurePassport = () => {
    const useLdap = process.env.LDAP_URL;

    // Local strategy is always configured for the admin user.
    passport.use(new LocalStrategy(
        async (username, password, done) => {
            try {
                const [rows] = await db.execute('SELECT * FROM users WHERE username = ?', [username]);
                if (rows.length === 0) {
                    return done(null, false, { message: 'Incorrect username.' });
                }
                const user = rows[0];

                // If the user exists but has no password (i.e., is a non-admin user),
                // they cannot log in via this password-based form.
                if (!user.password) {
                    return done(null, false, { message: 'Password login not available for this user.' });
                }
                const match = await bcrypt.compare(password, user.password);
                if (!match) {
                    return done(null, false, { message: 'Incorrect password.' });
                }
                return done(null, user);
            } catch (err) {
                return done(err);
            }
        }
    ));

    if (useLdap) {
        console.log('LDAP configuration found. Initializing LDAP strategy.');
        passport.use('ldapauth', new LdapStrategy({ // Give LDAP strategy a name
            server: {
                url: process.env.LDAP_URL,
                bindDN: process.env.LDAP_BIND_DN,
                bindCredentials: process.env.LDAP_BIND_PASSWORD,
                searchBase: process.env.LDAP_SEARCH_BASE,
                searchFilter: process.env.LDAP_SEARCH_FILTER
            }
        }));
    } else {
        console.log('No LDAP configuration. Using local strategy for all users.');
    }
    
    passport.serializeUser((user, done) => {
        // Handle both LDAP and local users
        const id = user.id ? `local:${user.id}` : `ldap:${user.dn}`;
        done(null, id);
    });

    passport.deserializeUser(async (id, done) => {
        const [source, identifier] = id.split(/:(.*)/s); // Split only on the first colon
        try {
            if (source === 'local') {
                // Fetch all necessary user fields to repopulate req.user, but omit the password.
            const [rows] = await db.execute('SELECT id, username, name, department, is_admin, is_active FROM users WHERE id = ?', [identifier]);
                done(null, rows.length ? rows[0] : null);
            } else if (source === 'ldap') {
                // For LDAP, the user object is stored directly in the session
                // A more robust implementation might re-fetch from LDAP here
                done(null, { dn: identifier, username: 'LDAP User' }); // Simplified for now
            } else {
                done(new Error('Invalid session source'));
            }
        } catch (err) {
            done(err);
        }
    });
};

// --- Authentication Routes ---

// This route handles the final step of admin login (password check)
app.post('/api/login', (req, res, next) => {
    // First, try to authenticate as a local user (for the admin)
    passport.authenticate('local', (err, user, info) => {
        if (err) { return next(err); }
        // This part is now primarily for admin password validation
        if (!user) {
            return res.status(401).json({ success: false, message: info.message || 'Login failed' });
        }
        if (user) {
            // If local authentication is successful, log in the user
            return req.logIn(user, (err) => {
                if (err) { return next(err); }
                const { password, ...userToSend } = user;
                return res.json({ success: true, message: 'Admin login successful', user: userToSend });
            });
        }

        // If local auth fails, and LDAP is enabled, try LDAP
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
            // If no LDAP and local auth failed, send the original local auth failure message
            return res.status(401).json({ success: false, message: info.message || 'Login failed' });
        }
    })(req, res, next);
});

// New endpoint for the initial user selection step
app.post('/api/login/user-select', async (req, res, next) => {
    const { userId } = req.body;
    if (!userId) {
        return res.status(400).json({ success: false, message: 'User ID is required.' });
    }

    try {
        const [rows] = await db.execute('SELECT * FROM users WHERE id = ?', [userId]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        const user = rows[0];

        if (user.is_admin) {
            // Admin needs to provide a password. Don't log them in yet.
            // Send back the username so the frontend can use it for the password step.
            return res.json({ success: true, passwordRequired: true, username: user.username });
        } else {
            // Non-admin, log them in directly without a password.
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

app.post('/api/logout', (req, res, next) => {
    req.logout(function(err) {
        if (err) { return next(err); }
        req.session.destroy(() => {
            res.clearCookie('connect.sid');
            res.json({ success: true, message: 'Logout successful' });
        });
    });
});

app.get('/api/status', (req, res) => {
    if (req.isAuthenticated()) {
        res.json({ isAuthenticated: true, user: req.user });
    } else {
        res.json({ isAuthenticated: false, user: null });
    }
});

// --- API Routes (Placeholders) ---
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

// New endpoint to get a list of departments
app.get('/api/departments', async (req, res) => {
    try {
        const [rows] = await db.execute('SELECT DISTINCT department FROM users ORDER BY department');
        const departments = rows.map(r => r.department);
        res.json(departments);
    } catch (error) {
        console.error('Failed to fetch departments:', error);
        res.status(500).json({ message: 'Error fetching departments' });
    }
});

// New endpoint to get users by department
app.get('/api/users/by-department/:department', async (req, res) => {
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

// This endpoint is now public so all users can see the tournament list.
app.get('/api/tournaments', async (req, res) => {
    try {
        const query = `
            SELECT
                t.*,
                COUNT(tp.user_id) AS participant_count
            FROM tournaments t
            LEFT JOIN tournament_participants tp ON t.id = tp.tournament_id
            GROUP BY t.id
            ORDER BY t.starts_at DESC
        `;
        const [tournaments] = await db.execute(query);
        res.json(tournaments);
    } catch (error) {
        console.error('Failed to fetch tournaments:', error);
        res.status(500).json({ message: 'Error fetching tournaments' });
    }
});

// Get details for a single tournament
app.get('/api/tournaments/:id', async (req, res) => {
    const { id } = req.params;
    try {
        // Fetch tournament details
        const [tournamentRows] = await db.execute('SELECT * FROM tournaments WHERE id = ?', [id]);
        if (tournamentRows.length === 0) {
            return res.status(404).json({ message: 'Tournament not found.' });
        }
        const tournament = tournamentRows[0];

        // Fetch participant list
        const [participantRows] = await db.execute( `SELECT u.id, u.name, u.username FROM tournament_participants tp JOIN users u ON tp.user_id = u.id WHERE tp.tournament_id = ? ORDER BY u.name`, [id] );

        // Fetch matches and player names
        const [matchRows] = await db.execute(
            `SELECT m.*, p1.name as player1_name, p2.name as player2_name
             FROM matches m
             LEFT JOIN users p1 ON m.player1_id = p1.id
             LEFT JOIN users p2 ON m.player2_id = p2.id
             WHERE m.tournament_id = ?
             ORDER BY m.round_number, m.match_in_round`,
            [id]
        );

        res.json({ ...tournament, participants: participantRows, matches: matchRows });
    } catch (error) {
        console.error(`Failed to fetch details for tournament ${id}:`, error);
        res.status(500).json({ message: 'Error fetching tournament details' });
    }
});

// Generate the bracket for a tournament
app.post('/api/tournaments/:id/generate-bracket', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        // 1. Check if bracket already exists
        const [existingMatches] = await connection.execute('SELECT COUNT(*) as count FROM matches WHERE tournament_id = ?', [id]);
        if (existingMatches[0].count > 0) {
            return res.status(400).json({ message: 'Bracket has already been generated.' });
        }

        // 2. Get participants
        const [participants] = await connection.execute('SELECT user_id FROM tournament_participants WHERE tournament_id = ?', [id]);
        if (participants.length < 2) {
            return res.status(400).json({ message: 'Not enough participants to generate a bracket.' });
        }

        // 3. Simple shuffle algorithm
        let participantIds = participants.map(p => p.user_id);
        for (let i = participantIds.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [participantIds[i], participantIds[j]] = [participantIds[j], participantIds[i]];
        }
        
        // 4. Create round 1 matches
        for (let i = 0; i < Math.floor(participantIds.length / 2); i++) {
            await connection.execute(
                'INSERT INTO matches (tournament_id, round_number, match_in_round, player1_id, player2_id) VALUES (?, ?, ?, ?, ?)',
                [id, 1, i + 1, participantIds[i*2], participantIds[i*2 + 1]]
            );
        }

        // 5. Handle a bye if there's an odd number of participants
        if (participantIds.length % 2 !== 0) {
            const byeUser = participantIds[participantIds.length - 1];
            await connection.execute(
                'INSERT INTO matches (tournament_id, round_number, match_in_round, player1_id, winner_id, status) VALUES (?, ?, ?, ?, ?, ?)',
                [id, 1, Math.ceil(participantIds.length / 2), byeUser, byeUser, 'Complete']
            );
        }

        // 6. Update tournament status
        await connection.execute("UPDATE tournaments SET status = 'In-Progress', enrollment = 'Closed' WHERE id = ?", [id]);

        await connection.commit();

        // After successfully generating, fetch the new matches to return to the client.
        const [newMatches] = await connection.execute(
            `SELECT m.*, p1.name as player1_name, p2.name as player2_name
             FROM matches m
             LEFT JOIN users p1 ON m.player1_id = p1.id
             LEFT JOIN users p2 ON m.player2_id = p2.id
             WHERE m.tournament_id = ?
             ORDER BY m.round_number, m.match_in_round`,
            [id]
        );
        res.status(201).json(newMatches);
    } catch (error) {
        await connection.rollback();
        console.error(`Failed to generate bracket for tournament ${id}:`, error);
        res.status(500).json({ message: 'Error generating bracket.' });
    } finally {
        connection.release();
    }
});

// Create a new tournament (Admins only)
app.post('/api/tournaments', ensureAdmin, async (req, res) => {
    const {
        name,
        game,
        enrollment_ends_at,
        starts_at,
        match_time_minutes,
        cool_off_minutes
    } = req.body;

    if (!name || !game || !starts_at) {
        return res.status(400).json({ message: 'Missing required fields: name, game, and starts_at are required.' });
    }

    try {
        const [result] = await db.execute(
            'INSERT INTO tournaments (name, game, enrollment_ends_at, starts_at, match_time_minutes, cool_off_minutes) VALUES (?, ?, ?, ?, ?, ?)',
            [name, game, enrollment_ends_at || null, starts_at, match_time_minutes || 15, cool_off_minutes || 5]
        );
        
        const [rows] = await db.execute('SELECT * FROM tournaments WHERE id = ?', [result.insertId]);
        res.status(201).json(rows[0]);
    } catch (error) {
        console.error('Failed to create tournament:', error);
        res.status(500).json({ message: 'Error creating tournament' });
    }
});

// Declare a winner for a match
app.post('/api/matches/:id/winner', ensureAdmin, async (req, res) => {
    const matchId = req.params.id;
    const { winnerId } = req.body;
    const connection = await db.getConnection();

    if (!winnerId) {
        connection.release();
        return res.status(400).json({ message: 'Winner ID is required.' });
    }

    try {
        await connection.beginTransaction();

        // 1. Update the current match
        await connection.execute(
            "UPDATE matches SET winner_id = ?, status = 'Complete' WHERE id = ?",
            [winnerId, matchId]
        );

        // 2. Get tournament and round info from the updated match
        const [currentMatchRows] = await connection.execute('SELECT tournament_id, round_number FROM matches WHERE id = ?', [matchId]);
        if (currentMatchRows.length === 0) {
            throw new Error('Match not found after update.');
        }
        const { tournament_id, round_number } = currentMatchRows[0];

        // 3. Check if the round is now complete
        const [pendingMatches] = await connection.execute(
            "SELECT COUNT(*) as count FROM matches WHERE tournament_id = ? AND round_number = ? AND status = 'Pending'",
            [tournament_id, round_number]
        );

        if (pendingMatches[0].count === 0) {
            // The round is complete, so we generate the next one
            const [winners] = await connection.execute('SELECT winner_id FROM matches WHERE tournament_id = ? AND round_number = ? ORDER BY match_in_round', [tournament_id, round_number]);
            const winnerIds = winners.map(w => w.winner_id);

            if (winnerIds.length === 1) {
                // This was the final match, tournament is over
                await connection.execute("UPDATE tournaments SET status = 'Finished' WHERE id = ?", [tournament_id]);
            } else if (winnerIds.length > 1) {
                // Generate the next round
                const nextRoundNumber = round_number + 1;
                for (let i = 0; i < Math.floor(winnerIds.length / 2); i++) {
                    await connection.execute('INSERT INTO matches (tournament_id, round_number, match_in_round, player1_id, player2_id) VALUES (?, ?, ?, ?, ?)', [tournament_id, nextRoundNumber, i + 1, winnerIds[i*2], winnerIds[i*2 + 1]]);
                }
                if (winnerIds.length % 2 !== 0) {
                    const byeUser = winnerIds[winnerIds.length - 1];
                    await connection.execute('INSERT INTO matches (tournament_id, round_number, match_in_round, player1_id, winner_id, status) VALUES (?, ?, ?, ?, ?, ?)', [tournament_id, nextRoundNumber, Math.ceil(winnerIds.length / 2), byeUser, byeUser, 'Complete']);
                }
            }
        }

        await connection.commit();

        // After updating, fetch the full list of matches to return to the client.
        const [updatedMatches] = await connection.execute(
            `SELECT m.*, p1.name as player1_name, p2.name as player2_name
             FROM matches m
             LEFT JOIN users p1 ON m.player1_id = p1.id
             LEFT JOIN users p2 ON m.player2_id = p2.id
             WHERE m.tournament_id = ?
             ORDER BY m.round_number, m.match_in_round`,
            [tournament_id]
        );
        res.json(updatedMatches);
    } catch (error) {
        await connection.rollback();
        console.error(`Failed to declare winner for match ${matchId}:`, error);
        res.status(500).json({ message: 'Error declaring winner.' });
    } finally {
        connection.release();
    }
});

// Reset a match winner
app.post('/api/matches/:id/reset', ensureAdmin, async (req, res) => {
    const matchId = req.params.id;
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        // First, find the tournament ID for the match
        const [matchRows] = await connection.execute('SELECT tournament_id FROM matches WHERE id = ?', [matchId]);
        if (matchRows.length === 0) {
            await connection.rollback();
            connection.release();
            return res.status(404).json({ message: 'Match not found.' });
        }
        const { tournament_id } = matchRows[0];

        // Reset the winner and status
        await connection.execute(
            "UPDATE matches SET winner_id = NULL, status = 'Pending' WHERE id = ?",
            [matchId]
        );

        // Fetch and return the updated list of all matches for the tournament
        const [updatedMatches] = await connection.execute(`SELECT m.*, p1.name as player1_name, p2.name as player2_name FROM matches m LEFT JOIN users p1 ON m.player1_id = p1.id LEFT JOIN users p2 ON m.player2_id = p2.id WHERE m.tournament_id = ? ORDER BY m.round_number, m.match_in_round`, [tournament_id]);
        
        await connection.commit();
        res.json(updatedMatches);
    } catch (error) {
        await connection.rollback();
        console.error(`Failed to reset match ${matchId}:`, error);
        res.status(500).json({ message: 'Error resetting match.' });
    } finally {
        connection.release();
    }
});

// Get leaderboard for a single tournament
app.get('/api/tournaments/:id/leaderboard', async (req, res) => {
    const { id } = req.params;
    try {
        const query = `
            SELECT
                u.id,
                u.name,
                (SELECT COUNT(*) FROM matches WHERE tournament_id = ? AND (player1_id = u.id OR player2_id = u.id)) AS matches_played,
                (SELECT COUNT(*) FROM matches WHERE tournament_id = ? AND winner_id = u.id) AS matches_won
            FROM tournament_participants tp
            JOIN users u ON tp.user_id = u.id
            WHERE tp.tournament_id = ?
            ORDER BY matches_won DESC, matches_played ASC, u.name ASC;
        `;
        const [leaderboard] = await db.execute(query, [id, id, id]);
        res.json(leaderboard);
    } catch (error) {
        console.error(`Failed to fetch leaderboard for tournament ${id}:`, error);
        res.status(500).json({ message: 'Error fetching leaderboard' });
    }
});


// Get enrollments for the current user
app.get('/api/me/enrollments', ensureAuthenticated, async (req, res) => {
    try {
        const [rows] = await db.execute('SELECT tournament_id FROM tournament_participants WHERE user_id = ?', [req.user.id]);
        const enrollmentIds = rows.map(r => r.tournament_id);
        res.json(enrollmentIds);
    } catch (error) {
        console.error('Failed to fetch user enrollments:', error);
        res.status(500).json({ message: 'Error fetching enrollments' });
    }
});

// Enroll in a tournament
app.post('/api/tournaments/:id/enroll', ensureAuthenticated, async (req, res) => {
    const tournamentId = req.params.id;
    const userId = req.user.id;

    try {
        // 1. Check if the tournament exists and is open for enrollment
        const [tournamentRows] = await db.execute('SELECT enrollment FROM tournaments WHERE id = ?', [tournamentId]);
        if (tournamentRows.length === 0) {
            return res.status(404).json({ message: 'Tournament not found.' });
        }
        if (tournamentRows[0].enrollment !== 'Open') {
            return res.status(400).json({ message: 'This tournament is not open for enrollment.' });
        }

        // 2. Insert the enrollment
        await db.execute('INSERT INTO tournament_participants (user_id, tournament_id) VALUES (?, ?)', [userId, tournamentId]);
        
        res.status(201).json({ success: true, message: 'Successfully enrolled in tournament.' });
    } catch (error) {
        // Handle potential duplicate entry error
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'You are already enrolled in this tournament.' });
        }
        console.error(`Failed to enroll user ${userId} in tournament ${tournamentId}:`, error);
        res.status(500).json({ message: 'Error enrolling in tournament.' });
    }
});

// --- User Management Routes (Admin Only) ---

// GET all users
app.get('/api/users', ensureAdmin, async (req, res) => {
    try {
        // Omit password hashes from the response for security
        const [users] = await db.execute('SELECT id, username, name, department, is_admin, is_active FROM users ORDER BY name');
        res.json(users);
    } catch (error) {
        console.error('Failed to fetch users:', error);
        res.status(500).json({ message: 'Error fetching users' });
    }
});

// Bulk create users
app.post('/api/users/bulk-create', ensureAdmin, async (req, res) => {
    const { usernames, department } = req.body;
    if (!usernames || !Array.isArray(usernames) || usernames.length === 0 || !department) {
        return res.status(400).json({ message: 'Usernames array and department are required.' });
    }

    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        for (const username of usernames) {
            // For non-admin users, name and username are the same initially.
            // Password is NULL as they don't use password auth.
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

// Promote a user to admin
app.put('/api/users/:id/promote', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    const { password } = req.body;

    if (!password) {
        return res.status(400).json({ message: 'A password is required to promote a user to admin.' });
    }

    try {
        const saltRounds = 10;
        const hashedPassword = await bcrypt.hash(password, saltRounds);
        await db.execute(
            'UPDATE users SET is_admin = TRUE, password = ? WHERE id = ?',
            [hashedPassword, id]
        );
        res.json({ success: true, message: 'User promoted to admin.' });
    } catch (error) {
        console.error(`Failed to promote user ${id}:`, error);
        res.status(500).json({ message: 'Error promoting user.' });
    }
});

// Revoke admin status from a user
app.put('/api/users/:id/revoke-admin', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    try {
        // Also nullify the password for security, as non-admins don't use it
        await db.execute('UPDATE users SET is_admin = FALSE, password = NULL WHERE id = ?', [id]);
        res.json({ success: true, message: 'Admin rights revoked.' });
    } catch (error) {
        console.error(`Failed to revoke admin for user ${id}:`, error);
        res.status(500).json({ message: 'Error revoking admin rights.' });
    }
});

// Archive/Unarchive a user
app.put('/api/users/:id/:action(archive|unarchive)', ensureAdmin, async (req, res) => {
    const { id, action } = req.params;
    const is_active = action === 'unarchive';
    try {
        await db.execute('UPDATE users SET is_active = ? WHERE id = ?', [is_active, id]);
        res.json({ success: true, message: `User ${action}d.` });
    } catch (error) {
        console.error(`Failed to ${action} user ${id}:`, error);
        res.status(500).json({ message: `Error ${action}ing user.` });
    }
});

// Delete a user
app.delete('/api/users/:id', ensureAdmin, async (req, res) => {
    const { id } = req.params;
    try {
        await db.execute('DELETE FROM users WHERE id = ?', [id]);
        res.json({ success: true, message: 'User deleted permanently.' });
    } catch (error) {
        console.error(`Failed to delete user ${id}:`, error);
        res.status(500).json({ message: 'Error deleting user.' });
    }
});

// --- Server Initialization ---
const startServer = async () => {
    await connectWithRetry();
    configurePassport();
    app.listen(PORT, () => {
        console.log(`Backend server is running on http://localhost:${PORT}`);
    });
};

startServer();
