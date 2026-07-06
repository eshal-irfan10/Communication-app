export interface User {
  id: string;
  username: string;
  email: string;
}

export interface Room {
  id: string;
  name: string;
  host_id: string;
  created_at: string;
}

export interface Participant {
  socketId: string;
  userId: string;
  username: string;
}

export interface WhiteboardStroke {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  lineWidth: number;
}

export interface ChatMessage {
  senderSocketId: string;
  senderUsername: string;
  message: string;
  timestamp: string;
}

export interface JoinRoomResponse {
  success?: boolean;
  error?: string;
  participants?: Participant[];
  whiteboard?: WhiteboardStroke[];
  room?: { id: string; name: string };
}
