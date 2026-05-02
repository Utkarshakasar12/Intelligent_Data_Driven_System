const { Pool } = require('pg');

const pool = new Pool({
  user: 'postgres',
  password: 'Utkarsha@06',
  host: 'localhost',
  port: 5432,
  database: 'Intelligent_Data_Driven_System', // ✅ EXACT NAME
});

module.exports = pool;