import { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { getSocketUrl } from '../api';
import type { JoinRoomResponse } from '../types';

export function useSocket(token: string | null) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!token) {
      setSocket(null);
      return;
    }

    const s = io(getSocketUrl(), {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    setSocket(s);

    return () => {
      s.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [token]);

  const joinRoom = (roomId: string): Promise<JoinRoomResponse> =>
    new Promise((resolve) => {
      if (!socket?.connected) {
        resolve({ error: 'Not connected' });
        return;
      }
      socket.emit('join-room', roomId, resolve);
    });

  const leaveRoom = () => {
    socket?.emit('leave-room');
  };

  return { socket, connected, joinRoom, leaveRoom };
}
