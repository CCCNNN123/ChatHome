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

      // 增强 messages 表：添加 file_url / reply_to / is_recalled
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
        if (!existingCols.includes('is_recalled')) {
          await pool.execute('ALTER TABLE messages ADD COLUMN is_recalled TINYINT(1) DEFAULT 0 AFTER reply_to')
          console.log('Added is_recalled to messages')
        }
      } catch (e) {
        console.log('Messages table already enhanced, skip')
      }

      // 增强 users 表：添加在线状态、签名、角色等
      try {
        const [cols]: any = await pool.execute('DESCRIBE users')
        const existingCols = cols.map((c: any) => c.Field)
        if (!existingCols.includes('role')) {
          await pool.execute('ALTER TABLE users ADD COLUMN role VARCHAR(20) DEFAULT \'user\' AFTER avatar')
          console.log('Added role to users')
        }
        if (!existingCols.includes('signature')) {
          await pool.execute('ALTER TABLE users ADD COLUMN signature VARCHAR(100) DEFAULT NULL AFTER avatar')
          console.log('Added signature to users')
        }
        if (!existingCols.includes('bio')) {
          await pool.execute('ALTER TABLE users ADD COLUMN bio VARCHAR(500) DEFAULT NULL AFTER signature')
          console.log('Added bio to users')
        }
        if (!existingCols.includes('online_status')) {
          await pool.execute('ALTER TABLE users ADD COLUMN online_status VARCHAR(20) DEFAULT \'offline\' AFTER bio')
          console.log('Added online_status to users')
        }
        if (!existingCols.includes('last_active')) {
          await pool.execute('ALTER TABLE users ADD COLUMN last_active TIMESTAMP DEFAULT CURRENT_TIMESTAMP AFTER online_status')
          console.log('Added last_active to users')
        }
        if (!existingCols.includes('level')) {
          await pool.execute('ALTER TABLE users ADD COLUMN level INT DEFAULT 1 AFTER last_active')
          console.log('Added level to users')
        }
        if (!existingCols.includes('likes')) {
          await pool.execute('ALTER TABLE users ADD COLUMN likes INT DEFAULT 0 AFTER level')
          console.log('Added likes to users')
        }
        if (!existingCols.includes('posts')) {
          await pool.execute('ALTER TABLE users ADD COLUMN posts INT DEFAULT 0 AFTER likes')
          console.log('Added posts to users')
        }
        if (!existingCols.includes('interests')) {
          await pool.execute('ALTER TABLE users ADD COLUMN interests JSON DEFAULT NULL AFTER posts')
          console.log('Added interests to users')
        }
      } catch (e) {
        console.log('Users table already enhanced, skip')
      }

      // 增强 room_users 表：添加角色
      try {
        const [cols]: any = await pool.execute('DESCRIBE room_users')
        const existingCols = cols.map((c: any) => c.Field)
        if (!existingCols.includes('role')) {
          await pool.execute('ALTER TABLE room_users ADD COLUMN role VARCHAR(20) DEFAULT \'member\' AFTER user_id')
          console.log('Added role to room_users')
        }
      } catch (e) {
        console.log('Room_users table already enhanced, skip')
      }

      // 确保 friends 表存在
      if (!existingTables.includes('friends')) {
        try {
          await pool.execute(`
          CREATE TABLE friends (
            id INT PRIMARY KEY AUTO_INCREMENT,
            user_id INT NOT NULL,
            friend_id INT NOT NULL,
            status VARCHAR(20) DEFAULT 'pending',
            message TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (friend_id) REFERENCES users(id) ON DELETE CASCADE,
            UNIQUE KEY unique_friendship (user_id, friend_id),
            INDEX idx_user_id (user_id),
            INDEX idx_friend_id (friend_id),
            INDEX idx_status (status)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `)
          console.log('Created friends table')
        } catch (e: any) {
          console.error('Failed to create friends table:', e.message)
        }
      }

      // 确保 tree_holes 表存在（树洞关键词数据）
      if (!existingTables.includes('tree_holes')) {
        try {
          await pool.execute(`
          CREATE TABLE tree_holes (
            id INT PRIMARY KEY AUTO_INCREMENT,
            user_id INT NOT NULL UNIQUE,
            keywords JSON NOT NULL,
            answers JSON,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            INDEX idx_user_id (user_id)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `)
          console.log('Created tree_holes table')
        } catch (e: any) {
          console.error('Failed to create tree_holes table:', e.message)
        }
      }

      // 确保 match_recommendations 表存在（匹配推送记录）
      if (!existingTables.includes('match_recommendations')) {
        try {
          await pool.execute(`
          CREATE TABLE match_recommendations (
            id INT PRIMARY KEY AUTO_INCREMENT,
            user_id INT NOT NULL,
            matched_user_id INT NOT NULL,
            similarity DECIMAL(5,2) NOT NULL,
            status VARCHAR(20) DEFAULT 'pending',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (matched_user_id) REFERENCES users(id) ON DELETE CASCADE,
            UNIQUE KEY unique_match (user_id, matched_user_id),
            INDEX idx_user_id (user_id),
            INDEX idx_status (status)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `)
          console.log('Created match_recommendations table')
        } catch (e: any) {
          console.error('Failed to create match_recommendations table:', e.message)
        }
      }

      // 确保 user_profile 表存在（个人主页自由编辑区）
      if (!existingTables.includes('user_profiles')) {
        try {
          await pool.execute(`
          CREATE TABLE user_profiles (
            id INT PRIMARY KEY AUTO_INCREMENT,
            user_id INT NOT NULL UNIQUE,
            cover_url VARCHAR(500),
            bio TEXT,
            mood VARCHAR(100),
            location VARCHAR(100),
            elements JSON DEFAULT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            INDEX idx_user_id (user_id)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `)
          console.log('Created user_profiles table')
        } catch (e: any) {
          console.error('Failed to create user_profiles table:', e.message)
        }
      }

      // 确保 games 表存在（狼人杀游戏主表）
      if (!existingTables.includes('games')) {
        try {
          await pool.execute(`
          CREATE TABLE games (
            id INT PRIMARY KEY AUTO_INCREMENT,
            status VARCHAR(20) DEFAULT 'waiting',
            phase VARCHAR(20) DEFAULT 'night',
            round INT DEFAULT 1,
            winner VARCHAR(20) DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_status (status)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `)
          console.log('Created games table')
        } catch (e: any) {
          console.error('Failed to create games table:', e.message)
        }
      }

      // 确保 game_players 表存在（游戏玩家）
      if (!existingTables.includes('game_players')) {
        try {
          await pool.execute(`
          CREATE TABLE game_players (
            id INT PRIMARY KEY AUTO_INCREMENT,
            game_id INT NOT NULL,
            user_id INT NOT NULL,
            username VARCHAR(50) NOT NULL,
            nickname VARCHAR(50) NOT NULL,
            role VARCHAR(20) NOT NULL,
            alive BOOLEAN DEFAULT TRUE,
            voted BOOLEAN DEFAULT FALSE,
            FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            UNIQUE KEY unique_game_user (game_id, user_id),
            INDEX idx_game_id (game_id),
            INDEX idx_user_id (user_id)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `)
          console.log('Created game_players table')
        } catch (e: any) {
          console.error('Failed to create game_players table:', e.message)
        }
      }

      // 确保 game_actions 表存在（游戏动作）
      if (!existingTables.includes('game_actions')) {
        try {
          await pool.execute(`
          CREATE TABLE game_actions (
            id INT PRIMARY KEY AUTO_INCREMENT,
            game_id INT NOT NULL,
            user_id INT NOT NULL,
            action_type VARCHAR(20) NOT NULL,
            target_user_id INT DEFAULT NULL,
            timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE,
            INDEX idx_game_id (game_id),
            INDEX idx_action_type (action_type)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `)
          console.log('Created game_actions table')
        } catch (e: any) {
          console.error('Failed to create game_actions table:', e.message)
        }
      }

      // 确保 feeds 表存在（朋友圈动态）
      if (!existingTables.includes('feeds')) {
        try {
          await pool.execute(`
          CREATE TABLE feeds (
            id INT PRIMARY KEY AUTO_INCREMENT,
            user_id INT NOT NULL,
            content TEXT,
            images TEXT,
            video_url VARCHAR(500),
            location VARCHAR(100),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            INDEX idx_user_id (user_id),
            INDEX idx_created_at (created_at)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `)
          console.log('Created feeds table')
        } catch (e: any) {
          console.error('Failed to create feeds table:', e.message)
        }
      }

      // 确保 feed_comments 表存在（朋友圈评论）
      if (!existingTables.includes('feed_comments')) {
        try {
          await pool.execute(`
          CREATE TABLE feed_comments (
            id INT PRIMARY KEY AUTO_INCREMENT,
            feed_id INT NOT NULL,
            user_id INT NOT NULL,
            content TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (feed_id) REFERENCES feeds(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            INDEX idx_feed_id (feed_id),
            INDEX idx_user_id (user_id)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `)
          console.log('Created feed_comments table')
        } catch (e: any) {
          console.error('Failed to create feed_comments table:', e.message)
        }
      }

      // 确保 feed_likes 表存在（朋友圈点赞）
      if (!existingTables.includes('feed_likes')) {
        try {
          await pool.execute(`
          CREATE TABLE feed_likes (
            id INT PRIMARY KEY AUTO_INCREMENT,
            feed_id INT NOT NULL,
            user_id INT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (feed_id) REFERENCES feeds(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            UNIQUE KEY unique_like (feed_id, user_id),
            INDEX idx_feed_id (feed_id),
            INDEX idx_user_id (user_id)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `)
          console.log('Created feed_likes table')
        } catch (e: any) {
          console.error('Failed to create feed_likes table:', e.message)
        }
      }

      // 打印现有表列表，确认状态
      try {
        const [finalTables]: any = await pool.execute('SHOW TABLES')
        const tableList = finalTables.map((t: any) => Object.values(t)[0])
        console.log('Current database tables:', tableList)
        console.log('Total', tableList.length, 'tables')
      } catch (e: any) {
        console.error('Failed to list tables:', e.message)
      }
    }
  } catch (error) {
    console.error('Error initializing database:', error)
  }
}
