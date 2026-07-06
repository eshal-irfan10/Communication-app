import { Server, Socket } from 'socket.io';
import { getUserFromToken } from './auth.js';
import { roomQueries } from './db.js';

interface RoomParticipant {
  socketId: string;
  userId: string;
  username: string;
}

interface WhiteboardStroke {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  lineWidth: number;
}

const activeRooms = new Map<string, Map<string, RoomParticipant>>();
const whiteboardState = new Map<string, WhiteboardStroke[]>();

function getRoomParticipants(roomId: string): Map<string, RoomParticipant> {
  if (!activeRooms.has(roomId)) {
    activeRooms.set(roomId, new Map());
  }
  return activeRooms.get(roomId)!;
}

function authenticateSocket(socket: Socket): { userId: string; username: string } | null {
  const token = socket.handshake.auth.token as string | undefined;
  if (!token) return null;
  const user = getUserFromToken(token);
  if (!user) return null;
  return { userId: user.id, username: user.username };
}

export function setupSocketHandlers(io: Server): void {
  io.use((socket, next) => {
    const user = authenticateSocket(socket);
    if (!user) {
      return next(new Error('Authentication required'));
    }
    socket.data.userId = user.userId;
    socket.data.username = user.username;
    next();
  });

  io.on('connection', (socket: Socket) => {
    const userId = socket.data.userId as string;
    const username = socket.data.username as string;

    socket.on('join-room', (roomId: string, callback?: (response: unknown) => void) => {
      const room = roomQueries.findById.get(roomId);
      if (!room) {
        callback?.({ error: 'Room not found' });
        return;
      }

      const participants = getRoomParticipants(roomId);
      participants.set(socket.id, { socketId: socket.id, userId, username });

      socket.join(roomId);
      socket.data.roomId = roomId;

      const others = [...participants.values()].filter((p) => p.socketId !== socket.id);

      socket.to(roomId).emit('user-joined', { socketId: socket.id, userId, username });

      const strokes = whiteboardState.get(roomId) || [];
      callback?.({
        success: true,
        participants: others,
        whiteboard: strokes,
        room: { id: room.id, name: room.name },
      });
    });

    socket.on('leave-room', () => {
      leaveRoom(socket);
    });

    // WebRTC signaling
    socket.on('offer', (data: { targetSocketId: string; offer: unknown }) => {
      io.to(data.targetSocketId).emit('offer', {
        offer: data.offer,
        senderSocketId: socket.id,
        senderUsername: username,
      });
    });

    socket.on('answer', (data: { targetSocketId: string; answer: unknown }) => {
      io.to(data.targetSocketId).emit('answer', {
        answer: data.answer,
        senderSocketId: socket.id,
      });
    });

    socket.on('ice-candidate', (data: { targetSocketId: string; candidate: unknown }) => {
      io.to(data.targetSocketId).emit('ice-candidate', {
        candidate: data.candidate,
        senderSocketId: socket.id,
      });
    });

    // Whiteboard
    socket.on('whiteboard-draw', (stroke: WhiteboardStroke) => {
      const roomId = socket.data.roomId as string | undefined;
      if (!roomId) return;

      if (!whiteboardState.has(roomId)) {
        whiteboardState.set(roomId, []);
      }
      whiteboardState.get(roomId)!.push(stroke);
      socket.to(roomId).emit('whiteboard-draw', stroke);
    });

    socket.on('whiteboard-clear', () => {
      const roomId = socket.data.roomId as string | undefined;
      if (!roomId) return;
      whiteboardState.set(roomId, []);
      socket.to(roomId).emit('whiteboard-clear');
    });

    // File sharing (chunked base64 over socket — encrypted in transit via WSS in production)
    socket.on(
      'file-share',
      (data: {
        targetSocketId?: string;
        fileName: string;
        fileType: string;
        fileSize: number;
        chunk: string;
        chunkIndex: number;
        totalChunks: number;
        fileId: string;
      }) => {
        const roomId = socket.data.roomId as string | undefined;
        if (!roomId) return;

        const payload = {
          ...data,
          senderSocketId: socket.id,
          senderUsername: username,
        };

        if (data.targetSocketId) {
          io.to(data.targetSocketId).emit('file-share', payload);
        } else {
          socket.to(roomId).emit('file-share', payload);
        }
      }
    );

    socket.on('chat-message', (message: string) => {
      const roomId = socket.data.roomId as string | undefined;
      if (!roomId || !message.trim()) return;
      io.to(roomId).emit('chat-message', {
        senderSocketId: socket.id,
        senderUsername: username,
        message: message.trim(),
        timestamp: new Date().toISOString(),
      });
    });

    socket.on('disconnect', () => {
      leaveRoom(socket);
    });
  });
}

function leaveRoom(socket: Socket): void {
  const roomId = socket.data.roomId as string | undefined;
  if (!roomId) return;

  const participants = activeRooms.get(roomId);
  if (participants) {
    participants.delete(socket.id);
    if (participants.size === 0) {
      activeRooms.delete(roomId);
      whiteboardState.delete(roomId);
    }
  }

  socket.to(roomId).emit('user-left', { socketId: socket.id, username: socket.data.username });
  socket.leave(roomId);
  delete socket.data.roomId;
}
