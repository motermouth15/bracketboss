// In your backend API's department routes file (e.g., routes/departments.js)

const express = require('express');
const router = express.Router();
const { getDb } = require('../config/db'); // Import the getDb function

/**
 * @route   PUT /api/departments/:name
 * @desc    Rename a department
 * @access  Private (Admin)
 */
router.put(
    '/:name', 
    async (req, res) => {
        // The database logic needs to be transactional to ensure data integrity.
        let connection;
        try {
            const pool = getDb(); // Get the initialized pool
            // Now, get a connection from the pool
            connection = await pool.getConnection();

            const oldName = req.params.name;
            const { name: newName } = req.body;

            if (!newName || !newName.trim()) {
                return res.status(400).json({ message: 'New department name is required.' });
            }

            const newNameTrimmed = newName.trim();

            // Start a transaction
            await connection.beginTransaction();

            // Prevent renaming to a name that already exists
            const [existingRows] = await connection.execute(
                'SELECT id FROM departments WHERE name = ?',
                [newNameTrimmed]
            );

            if (existingRows.length > 0) {
                await connection.rollback(); // Rollback before sending response
                return res.status(409).json({ message: `A department named "${newNameTrimmed}" already exists.` });
            }

            // --- Real Database Logic for MySQL ---
            // Step 1: Update the department name in the 'departments' table.
            const [departmentUpdateResult] = await connection.execute(
                'UPDATE departments SET name = ? WHERE name = ?',
                [newNameTrimmed, oldName]
            );

            // If no department with the old name was found, return a 404.
            if (departmentUpdateResult.affectedRows === 0) {
                await connection.rollback(); // Rollback before sending response
                return res.status(404).json({ message: `Department '${oldName}' not found.` });
            }

            // Step 2: Perform a cascading update on all users in the old department.
            await connection.execute(
                'UPDATE users SET department = ? WHERE department = ?',
                [newNameTrimmed, oldName]
            );

            // If all queries were successful, commit the transaction.
            await connection.commit();

            res.status(200).json({ message: 'Department renamed successfully.' });

        } catch (error) {
            // If an error occurs, rollback the transaction.
            if (connection) {
                await connection.rollback();
            }
            console.error('Error renaming department:', error);
            res.status(500).json({ message: 'Server error while renaming department.' });
        } finally {
            // This is crucial: always release the connection back to the pool
            // in the 'finally' block to prevent connection leaks.
            if (connection) {
                connection.release();
            }
        }
    }
);

/**
 * @route   GET /api/departments
 * @desc    Get all department names
 * @access  Public or Private (adjust as needed)
 */
router.get('/', async (req, res) => {
    try {
        const pool = getDb();
        // Query the new departments table
        const [rows] = await pool.query('SELECT name FROM departments ORDER BY name ASC');
        // The frontend expects a simple array of strings, so we map the result.
        const departmentNames = rows.map(row => row.name);
        res.json(departmentNames);
    } catch (error) {
        console.error('Error fetching departments:', error);
        res.status(500).json({ message: 'Server error while fetching departments.' });
    }
});

/**
 * @route   POST /api/departments
 * @desc    Create a new department
 * @access  Private (Admin)
 */
router.post('/', async (req, res) => {
    const { name } = req.body;

    if (!name || !name.trim()) {
        return res.status(400).json({ message: 'Department name is required.' });
    }

    const newNameTrimmed = name.trim();
    try {
        const pool = getDb();

        // Check if a department with the same name already exists to prevent duplicates.
        // This can be done directly on the pool.
        const [existingRows] = await pool.execute(
            'SELECT id FROM departments WHERE name = ?',
            [newNameTrimmed]
        );

        if (existingRows.length > 0) {
            return res.status(409).json({ message: `A department named "${newNameTrimmed}" already exists.` });
        }

        // Insert the new department into the database.
        await pool.execute('INSERT INTO departments (name) VALUES (?)', [newNameTrimmed]);

        res.status(201).json({ message: 'Department created successfully.' });
    } catch (error) {
        console.error('Error creating department:', error);
        res.status(500).json({ message: 'Server error while creating department.' });
    }
});

module.exports = router;
