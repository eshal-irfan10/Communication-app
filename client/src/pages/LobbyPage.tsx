import { FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import type { Room } from '../types';
import './Lobby.css';

export default function LobbyPage() {
  const { user, logout } = useAuth();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomName, setRoomName] = useState('');
  const [joinId, setJoinId] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const loadRooms = () => {
    api
      .getRooms()
      .then(setRooms)
      .catch(() => setError('Failed to load rooms'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadRooms();
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!roomName.trim()) return;
    setCreating(true);
    setError('');
    try {
      const room = await api.createRoom(roomName.trim());
      navigate(`/room/${room.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create room');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinById = async (e: FormEvent) => {
    e.preventDefault();
    const id = joinId.trim();
    if (!id) return;
    setJoining(true);
    setError('');
    try {
      await api.getRoom(id);
      navigate(`/room/${id}`);
    } catch {
      setError('Room not found. Check the ID and try again.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="lobby-page">
      <header className="lobby-header">
        <h1>Connect</h1>
        <div className="user-info">
          <span>Hi, {user?.username}</span>
          <button className="btn-secondary" onClick={logout}>
            Sign out
          </button>
        </div>
      </header>

      <form className="create-room" onSubmit={handleCreate}>
        <input
          placeholder="New room name..."
          value={roomName}
          onChange={(e) => setRoomName(e.target.value)}
        />
        <button type="submit" className="btn-primary" disabled={creating}>
          {creating ? 'Creating...' : 'Create room'}
        </button>
      </form>

      <form className="join-room" onSubmit={handleJoinById}>
        <input
          placeholder="Enter room ID to join..."
          value={joinId}
          onChange={(e) => setJoinId(e.target.value)}
        />
        <button type="submit" className="btn-secondary" disabled={joining}>
          {joining ? 'Joining...' : 'Join with ID'}
        </button>
      </form>

      {error && <p className="error-msg">{error}</p>}

      <section className="room-list">
        <h2>Available rooms</h2>
        {loading ? (
          <p className="empty-rooms">Loading rooms...</p>
        ) : rooms.length === 0 ? (
          <p className="empty-rooms">No rooms yet. Create one to get started.</p>
        ) : (
          <div className="room-grid">
            {rooms.map((room) => (
              <div key={room.id} className="room-card">
                <div>
                  <div className="room-name">{room.name}</div>
                  <div className="room-id">ID: {room.id}</div>
                </div>
                <button className="btn-primary" onClick={() => navigate(`/room/${room.id}`)}>
                  Join
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
