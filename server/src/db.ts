import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const dbPath = path.join(dataDir, 'app.db');

const db = new Database(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    host_id TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (host_id) REFERENCES users(id)
  );
`);

export interface User {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  created_at: string;
}

export interface Room {
  id: string;
  name: string;
  host_id: string;
  created_at: string;
}

export const userQueries = {
  findByEmail: db.prepare<[string], User | undefined>('SELECT * FROM users WHERE email = ?'),
  findByUsername: db.prepare<[string], User | undefined>('SELECT * FROM users WHERE username = ?'),
  findById: db.prepare<[string], User | undefined>('SELECT * FROM users WHERE id = ?'),
  create: db.prepare<[string, string, string, string]>(
    'INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)'
  ),
};

export const roomQueries = {
  findById: db.prepare<[string], Room | undefined>('SELECT * FROM rooms WHERE id = ?'),
  create: db.prepare<[string, string, string]>(
    'INSERT INTO rooms (id, name, host_id) VALUES (?, ?, ?)'
  ),
  list: db.prepare<[], Room[]>('SELECT * FROM rooms ORDER BY created_at DESC LIMIT 50'),
  delete: db.prepare<[string]>('DELETE FROM rooms WHERE id = ?'),
};

export default db;
