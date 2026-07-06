import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import http from 'http';
import { Server } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { registerUser, loginUser, verifyToken } from './auth.js';
import { roomQueries, userQueries } from './db.js';
import { setupSocketHandlers } from './socket.js';

const PORT = parseInt(process.env.PORT || '3001', 10);

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '1mb' }));

function authMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const payload = verifyToken(header.slice(7));
  if (!payload) {
    res.status(401).json({ error: 'Invalid token' });
    return;
  }
  req.user = payload;
  next();
}

declare global {
  namespace Express {
    interface Request {
      user?: { userId: string; username: string; email: string };
    }
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.post('/api/auth/register', async (req, res) => {
  const { username, email, password } = req.body;
  const result = await registerUser(username, email, password);
  if ('error' in result) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const result = await loginUser(email, password);
  if ('error' in result) {
    res.status(401).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = userQueries.findById.get(req.user!.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ id: user.id, username: user.username, email: user.email });
});

app.get('/api/rooms', authMiddleware, (_req, res) => {
  const rooms = roomQueries.list.all();
  res.json(rooms);
});

app.post('/api/rooms', authMiddleware, (req, res) => {
  const { name } = req.body;
  if (!name?.trim()) {
    res.status(400).json({ error: 'Room name is required' });
    return;
  }
  const id = uuidv4().slice(0, 8);
  roomQueries.create.run(id, name.trim(), req.user!.userId);
  const room = roomQueries.findById.get(id);
  res.status(201).json(room);
});

app.get('/api/rooms/:id', authMiddleware, (req, res) => {
  const id = req.params.id as string;
  const room = roomQueries.findById.get(id);
  if (!room) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }
  res.json(room);
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: true, credentials: true },
});

setupSocketHandlers(io);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
