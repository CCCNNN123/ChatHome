import mysql from 'mysql2/promise'
import dotenv from 'dotenv'

dotenv.config()

// 先创建数据库连接（不指定数据库）
export async function createDatabaseIfNotExists() {
  const connection = await mysql.createConnection({
    host: process.env.MYSQL_HOST,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
  })

  await connection.execute(`CREATE DATABASE IF NOT EXISTS ${process.env.MYSQL_DATABASE} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`)
  await connection.end()
  console.log('Database created or already exists')
}

// 正常的数据库连接池
export const pool = mysql.createPool({
  host: process.env.MYSQL_HOST,
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
})

export async function initDatabase() {
  try {
    // 检查表是否存在，如果不存在才创建
    const [tables]: any = await pool.execute('SHOW TABLES')
    const existingTables = tables.map((t: any) => Object.values(t)[0])

    if (existingTables.length === 0) {
      console.log('Creating database tables for the first time...')

      await pool.execute(`
        CREATE TABLE users (
          id INT PRIMARY KEY AUTO_INCREMENT,
          username VARCHAR(50) NOT NULL UNIQUE,
          password VARCHAR(255) NOT NULL,
          nickname VARCHAR(50),
          avatar VARCHAR(255),
          role VARCHAR(20) DEFAULT 'user',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `)

      await pool.execute(`
        CREATE TABLE rooms (
          id INT PRIMARY KEY AUTO_INCREMENT,
          name VARCHAR(100) NOT NULL,
          description TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `)

      await pool.execute(`
        CREATE TABLE room_users (
          id INT PRIMARY KEY AUTO_INCREMENT,
          room_id INT NOT NULL,
          user_id INT NOT NULL,
          joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
          UNIQUE KEY unique_room_user (room_id, user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `)

      await pool.execute(`
        CREATE TABLE messages (
          id INT PRIMARY KEY AUTO_INCREMENT,
          message_id VARCHAR(36) NOT NULL UNIQUE,
          room_id INT NOT NULL,
          user_id INT NOT NULL,
          content TEXT NOT NULL,
          message_type VARCHAR(20) DEFAULT 'text',
          emoji VARCHAR(100),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
          INDEX idx_message_id (message_id),
          INDEX idx_room_created (room_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `)

      await pool.execute(`
        CREATE TABLE IF NOT EXISTS message_reads (
          id INT PRIMARY KEY AUTO_INCREMENT,
          message_id VARCHAR(36) NOT NULL,
          user_id INT NOT NULL,
          read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
          UNIQUE KEY unique_message_reader (message_id, user_id),
          INDEX idx_message_id (message_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `)

      await pool.execute(`
        CREATE TABLE knowledge_docs (
          id INT PRIMARY KEY AUTO_INCREMENT,
          filename VARCHAR(255) NOT NULL,
          file_path VARCHAR(500) NOT NULL,
          chunk_count INT DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `)

      console.log('Database tables created successfully')
    } else {
      console.log('Database tables already exist, skipping initialization')

      // 确保 message_reads 表存在（新增的表）
      if (!existingTables.includes('message_reads')) {
        await pool.execute(`
          CREATE TABLE IF NOT EXISTS message_reads (
            id INT PRIMARY KEY AUTO_INCREMENT,
            message_id VARCHAR(36) NOT NULL,
            user_id INT NOT NULL,
            read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            UNIQUE KEY unique_message_reader (message_id, user_id),
            INDEX idx_message_id (message_id)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `)
        console.log('Created message_reads table')
      }

      // 增强 rooms 表：添加 is_private / last_message / member_count（新增字段，兼容旧表）
      try {
        const [cols]: any = await pool.execute('DESCRIBE rooms')
        const existingCols = cols.map((c: any) => c.Field)
        if (!existingCols.includes('is_private')) {
          await pool.execute('ALTER TABLE rooms ADD COLUMN is_private TINYINT(1) DEFAULT 0 AFTER description')
          console.log('Added is_private to rooms')
        }
        if (!existingCols.includes('created_by')) {
          await pool.execute('ALTER TABLE rooms ADD COLUMN created_by INT DEFAULT NULL AFTER description, ADD INDEX idx_created_by (created_by)')
          console.log('Added created_by to rooms')
        }
      } catch (e) {
        console.log('Rooms table already enhanced, skip')
      }

      // 增强 messages 表：添加 file_url / reply_to
      try {
        const [cols]: any = await pool.execute('DESCRIBE messages')
        const existingCols = cols.map((c: any) => c.Field)
        if (!existingCols.includes('file_url')) {
          await pool.execute('ALTER TABLE messages ADD COLUMN file_url VARCHAR(500) DEFAULT NULL AFTER emoji')
          console.log('Added file_url to messages')
        }
        if (!existingCols.includes('file_name')) {
          await pool.execute('ALTER TABLE messages ADD COLUMN file_name VARCHAR(255) DEFAULT NULL AFTER file_url')
          console.log('Added file_name to messages')
        }
        if (!existingCols.includes('reply_to')) {
          await pool.execute('ALTER TABLE messages ADD COLUMN reply_to VARCHAR(36) DEFAULT NULL AFTER file_name, ADD INDEX idx_reply_to (reply_to)')
          console.log('Added reply_to to messages')
        }
      } catch (e) {
        console.log('Messages table already enhanced, skip')
      }
    }
  } catch (error) {
    console.error('Error initializing database:', error)
    throw error
  }
}
