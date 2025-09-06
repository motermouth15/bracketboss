const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');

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

let db;

const setupDatabase = async () => {
    try{
    // 1. Create users table
    await db.execute(`
        CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            username VARCHAR(255) NOT NULL UNIQUE,
            password VARCHAR(255),
            name VARCHAR(255) NOT NULL,
            department VARCHAR(255) NOT NULL,
            is_admin BOOLEAN DEFAULT FALSE,
            is_active BOOLEAN DEFAULT TRUE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    console.log('Users table checked/created.');

        // 2. Seed users table

    if (process.env.ADMIN_USER && process.env.ADMIN_PASSWORD) {
        const adminUser = process.env.ADMIN_USER;
        const [rows] = await db.execute('SELECT COUNT(*) as count FROM users WHERE username = ?', [adminUser]);

        if (rows[0].count === 0) {
            console.log(`Admin user '${adminUser}' not found. Creating...`);
            const adminPass = process.env.ADMIN_PASSWORD;
            const saltRounds = 10;
            const hashedPassword = await bcrypt.hash(adminPass, saltRounds);

            await db.execute('INSERT INTO users (username, password, name, department, is_admin, is_active) VALUES (?, ?, ?, ?, ?, ?)',
            [adminUser, hashedPassword, 'Administrator', 'IT', true, true]);

            console.log(`Default admin user '${adminUser}' created successfully.`);
        } else {
            console.log(`Admin user '${adminUser}' already exists. Skipping creation.`);
        }
    }
    const seedUsers = [
        ['john.doe', 'John Doe', 'Sales', null, false, true],
        ['jane.smith', 'Jane Smith', 'Sales', null, false, true],
        ['peter.jones', 'Peter Jones', 'Marketing', null, false, true],
    ];

    const [existingUsers] = await db.execute('SELECT COUNT(*) as count FROM users');
    if(existingUsers[0].count <= 10){
            const sql = 'INSERT IGNORE INTO users (username, name, department, password, is_admin, is_active) VALUES ?';
            const [result] = await db.query(sql, [seedUsers]);
            if (result.affectedRows > 0) {
                console.log(`Created ${result.affectedRows} seed users.`);
            }
        }

    // 1.5. Create and seed departments table (Moved to after user seeding)
    await db.execute(`
        CREATE TABLE IF NOT EXISTS departments (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(255) NOT NULL UNIQUE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    console.log('Departments table checked/created.');

    // Seed the departments table with any distinct departments from the users table
    await db.execute(`
        INSERT IGNORE INTO departments (name)
        SELECT DISTINCT department FROM users WHERE department IS NOT NULL AND department != ''
    `);

    // Create and seed settings table
    await db.execute(`
        CREATE TABLE IF NOT EXISTS settings (
            setting_key VARCHAR(50) PRIMARY KEY,
            setting_value VARCHAR(255) NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )
    `);
    console.log('Settings table checked/created.');

    // Seed the settings table with a default theme if it doesn't exist.
    await db.execute(`
        INSERT IGNORE INTO settings (setting_key, setting_value) VALUES ('theme', 'default')
    `);

    // 3. Create tournaments table
    await db.execute(`
        CREATE TABLE IF NOT EXISTS tournaments (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            game VARCHAR(255) NOT NULL,
            status VARCHAR(50) NOT NULL DEFAULT 'Upcoming',
            enrollment VARCHAR(50) NOT NULL DEFAULT 'Open',
            enrollment_ends_at DATETIME,
            starts_at DATETIME NOT NULL,
            match_time_minutes INT DEFAULT 15,
            cool_off_minutes INT DEFAULT 5,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);
    console.log('Tournaments table checked/created.');

    // Add max_participants column if it doesn't exist
    const [tournamentColumns] = await db.execute(`
        SELECT COUNT(*) as count 
        FROM INFORMATION_SCHEMA.COLUMNS 
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'tournaments' AND COLUMN_NAME = 'max_participants'
    `, [process.env.DB_NAME]);

    if (tournamentColumns[0].count === 0) {
        console.log("Adding 'max_participants' column to tournaments table...");
        await db.execute('ALTER TABLE tournaments ADD COLUMN max_participants INT DEFAULT NULL AFTER enrollment');
    }

    // 4. Seed tournaments table if it's empty
    const [tournaments] = await db.execute('SELECT COUNT(*) as count FROM tournaments');
    if (tournaments[0].count === 0) {
        console.log('Seeding tournaments table...');
        const seedTournaments = [
            ['Super Smash Bros. Melee Weekly', 'Super Smash Bros. Melee', 'In-Progress', 'Open', new Date(), new Date()],
            ['Mario Kart 8 Deluxe Grand Prix', 'Mario Kart 8', 'Upcoming', 'Open', new Date(Date.now() + 14 * 86400000), new Date(Date.now() + 13 * 86400000)],
            ['Street Fighter 6 Local Throwdown', 'Street Fighter 6', 'Upcoming', 'Closed', new Date(Date.now() + 3 * 86400000), new Date()],
            ['Annual Tekken 7 Championship', 'Tekken 7', 'Finished', 'Closed', new Date(Date.now() - 30 * 86400000), new Date(Date.now() - 37 * 86400000)],
            ['Hearthstone Fireside Gathering', 'Hearthstone', 'Finished', 'Closed', new Date('2023-01-01'), new Date('2022-12-25')]
        ];

        const sql = 'INSERT INTO tournaments (name, game, status, enrollment, starts_at, enrollment_ends_at) VALUES ?';
        const [result] = await db.query(sql, [seedTournaments]);
        if (result.affectedRows > 0) {
            console.log(`Tournaments table seeded with ${result.affectedRows} entries.`);
        }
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

    // Add scheduling columns to matches table if they don't exist
    const [matchColumns] = await db.execute(`
        SELECT COUNT(*) as count 
        FROM INFORMATION_SCHEMA.COLUMNS 
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'matches' AND COLUMN_NAME = 'scheduled_start_time'
    `, [process.env.DB_NAME]);

    if (matchColumns[0].count === 0) {
        console.log("Adding scheduling columns to matches table...");
        await db.execute('ALTER TABLE matches ADD COLUMN scheduled_start_time DATETIME DEFAULT NULL AFTER status');
        await db.execute('ALTER TABLE matches ADD COLUMN scheduled_end_time DATETIME DEFAULT NULL AFTER scheduled_start_time');
    }

    // Add placeholder columns to matches table if they don't exist
    const [placeholderColumns] = await db.execute(`
        SELECT COUNT(*) as count 
        FROM INFORMATION_SCHEMA.COLUMNS 
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'matches' AND COLUMN_NAME = 'player1_placeholder'
    `, [process.env.DB_NAME]);

    if (placeholderColumns[0].count === 0) {
        console.log("Adding placeholder columns to matches table...");
        await db.execute('ALTER TABLE matches ADD COLUMN player1_placeholder VARCHAR(255) DEFAULT NULL AFTER winner_id');
        await db.execute('ALTER TABLE matches ADD COLUMN player2_placeholder VARCHAR(255) DEFAULT NULL AFTER player1_placeholder');
    }

    // Add blackout_times column to tournaments table if it doesn't exist
    const [blackoutColumns] = await db.execute(`
        SELECT COUNT(*) as count 
        FROM INFORMATION_SCHEMA.COLUMNS 
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'tournaments' AND COLUMN_NAME = 'blackout_times'
    `, [process.env.DB_NAME]);

    if (blackoutColumns[0].count === 0) {
        console.log("Adding 'blackout_times' column to tournaments table...");
        await db.execute('ALTER TABLE tournaments ADD COLUMN blackout_times JSON DEFAULT NULL AFTER cool_off_minutes');
    }
    } catch (error) {
        console.error('Error setting up database:', error);
        throw error;
    }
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

const getDb = () => {
    if (!db) {
        throw new Error('Database not initialized. Call connectWithRetry first.');
    }
    return db;
};

module.exports = { connectWithRetry, getDb };
