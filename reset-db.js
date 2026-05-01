const mysql = require('mysql2/promise');
require('dotenv').config();

async function reset() {
  try {
    const db = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'conference_db'
    });

    console.log('Connecting to database to clear tables...');

    // Disable foreign key checks temporarily so we can drop tables in any order
    await db.query('SET FOREIGN_KEY_CHECKS = 0');
    
    // Drop all tables
    await db.query('DROP TABLE IF EXISTS Papers');
    await db.query('DROP TABLE IF EXISTS Conferences');
    await db.query('DROP TABLE IF EXISTS Users');
    
    // Re-enable foreign key checks
    await db.query('SET FOREIGN_KEY_CHECKS = 1');
    
    console.log('Success! All data has been cleared.');
    console.log('You can now run "node index.js" to start fresh and recreate the tables!');
    process.exit(0);
  } catch (error) {
    console.error('Error clearing database:', error);
    process.exit(1);
  }
}

reset();
