const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

let db;

// Database Setup
async function initDb() {
  try {
    // First connect without database to create it if it doesn't exist
    const tempDb = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || ''
    });
    await tempDb.query(`CREATE DATABASE IF NOT EXISTS \`${process.env.DB_NAME || 'conference_db'}\`;`);
    await tempDb.end();

    // Now connect to the newly created/existing database
    db = await mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'conference_db',
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });

    console.log('Connected to the MySQL database.');

    // Create Users table
    await db.query(`CREATE TABLE IF NOT EXISTS Users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(255) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      role VARCHAR(50) NOT NULL
    )`);

    // Create Conferences table
    await db.query(`CREATE TABLE IF NOT EXISTS Conferences (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      startDate DATE,
      endDate DATE,
      description TEXT
    )`);

    // Create Papers table
    await db.query(`CREATE TABLE IF NOT EXISTS Papers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      abstract TEXT,
      authorId INT,
      status VARCHAR(50) DEFAULT 'Under Review',
      submissionDate DATETIME,
      FOREIGN KEY(authorId) REFERENCES Users(id)
    )`);
    
    // In case table already exists, add the column
    try {
      await db.query('ALTER TABLE Papers ADD COLUMN abstract TEXT');
    } catch (e) {
      // Ignore if column already exists
    }

    // Insert dummy data if Conferences table is empty
    const [confRows] = await db.query("SELECT COUNT(*) AS count FROM Conferences");
    if (confRows[0].count === 0) {
      await db.query(`INSERT INTO Conferences (title, startDate, endDate, description) VALUES 
        ('Global AI Summit 2026', '2026-10-10', '2026-10-12', 'The premier conference for AI professionals.')`);
    }

    // Insert dummy users
    const [userRows] = await db.query("SELECT COUNT(*) AS count FROM Users");
    if (userRows[0].count === 0) {
      await db.query(`INSERT INTO Users (email, password, role) VALUES ('usahithk@gmail.com', 'Silencer@2007', 'admin')`);
      await db.query(`INSERT INTO Users (email, password, role) VALUES ('user@test.com', 'user123', 'user')`);
    } else {
      // Ensure this specific user is ALWAYS an admin, even if they registered previously as a regular user
      await db.query(`UPDATE Users SET role = 'admin' WHERE email = 'usahithk@gmail.com'`);
    }

  } catch (err) {
    console.error('Error connecting to database. Make sure MySQL is running, your credentials in .env are correct, and the database conference_db exists.', err.message);
  }
}

initDb();

// API Routes

// Health Check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'API is running' });
});

// Auth
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const [rows] = await db.query('SELECT * FROM Users WHERE email = ? AND password = ?', [email, password]);
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const row = rows[0];
    res.json({ id: row.id, email: row.email, role: row.role });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/register', async (req, res) => {
  try {
    const { email, password } = req.body;
    const role = 'user'; // All new users default to participant
    
    const [existing] = await db.query('SELECT * FROM Users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Email already in use' });
    }
    
    const [result] = await db.query('INSERT INTO Users (email, password, role) VALUES (?, ?, ?)', [email, password, role]);
    res.json({ id: result.insertId, email, role });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Conferences
app.get('/api/conferences', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM Conferences');
    res.json({ data: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/conferences', async (req, res) => {
  try {
    const { title, startDate, endDate, description } = req.body;
    const [result] = await db.query('INSERT INTO Conferences (title, startDate, endDate, description) VALUES (?, ?, ?, ?)',
      [title, startDate, endDate, description]
    );
    res.json({ id: result.insertId, title, startDate, endDate, description });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Papers
app.get('/api/papers', async (req, res) => {
  try {
    let query = 'SELECT * FROM Papers';
    let params = [];
    if (req.query.authorId) {
      query += ' WHERE authorId = ?';
      params.push(req.query.authorId);
    }
    const [rows] = await db.query(query, params);
    res.json({ data: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/papers', async (req, res) => {
  try {
    const { title, abstract, authorId, status, submissionDate } = req.body;
    const date = submissionDate || new Date().toISOString().slice(0, 19).replace('T', ' '); // MySQL DATETIME format
    const [result] = await db.query('INSERT INTO Papers (title, abstract, authorId, status, submissionDate) VALUES (?, ?, ?, ?, ?)',
      [title, abstract || null, authorId || null, status, date]
    );
    res.json({ id: result.insertId, title, abstract, status });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/papers/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    await db.query('UPDATE Papers SET status = ? WHERE id = ?', [status, req.params.id]);
    res.json({ id: req.params.id, status });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/papers/:id', async (req, res) => {
  try {
    const { title, abstract, status } = req.body;
    await db.query('UPDATE Papers SET title = ?, abstract = ?, status = ? WHERE id = ?', [title, abstract, status, req.params.id]);
    res.json({ id: req.params.id, title, abstract, status });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
