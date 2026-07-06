import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Chat from '../components/Chat';
import FileShare from '../components/FileShare';
import VideoGrid from '../components/VideoGrid';
import Whiteboard from '../components/Whiteboard';
import { useAuth } from '../context/AuthContext';
import { useWebRTC } from '../hooks/useWebRTC';
import { useSocket } from '../hooks/useSocket';
import type { WhiteboardStroke } from '../types';
import './Room.css';

type SidebarTab = 'chat' | 'whiteboard';

export default function RoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const { socket, connected, joinRoom, leaveRoom } = useSocket(token);
  const [roomName, setRoomName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('chat');
  const [whiteboardStrokes, setWhiteboardStrokes] = useState<WhiteboardStroke[]>([]);
  const [copied, setCopied] = useState(false);
  const joinedRef = useRef(false);

  const { remoteStreams, connectToParticipant, cleanup } = useWebRTC(socket, localStream);

  const startMedia = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setCameraStream(stream);
      setLocalStream(stream);
    } catch {
      setError('Camera/microphone access denied. Please allow permissions and reload.');
    }
  }, []);

  useEffect(() => {
    startMedia();
    return () => {
      cameraStream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!socket || !connected || !roomId || joinedRef.current) return;

    joinRoom(roomId).then((res) => {
      if (res.error) {
        setError(res.error);
        setLoading(false);
        return;
      }
      joinedRef.current = true;
      setRoomName(res.room?.name || roomId);
      setWhiteboardStrokes(res.whiteboard || []);
      res.participants?.forEach(connectToParticipant);
      setLoading(false);
    });
  }, [socket, connected, roomId, joinRoom, connectToParticipant]);

  const toggleVideo = () => {
    if (!localStream) return;
    localStream.getVideoTracks().forEach((t) => { t.enabled = !t.enabled; });
    setVideoEnabled((v) => !v);
  };

  const toggleAudio = () => {
    if (!localStream) return;
    localStream.getAudioTracks().forEach((t) => { t.enabled = !t.enabled; });
    setAudioEnabled((v) => !v);
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      cameraStream?.getTracks().forEach((t) => t.stop());
      await startMedia();
      setScreenSharing(false);
      return;
    }
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screen.getVideoTracks()[0].onended = () => {
        setScreenSharing(false);
        startMedia();
      };
      localStream?.getVideoTracks().forEach((t) => t.stop());
      if (cameraStream) {
        const audioTracks = cameraStream.getAudioTracks();
        const newStream = new MediaStream([...screen.getVideoTracks(), ...audioTracks]);
        setLocalStream(newStream);
      } else {
        setLocalStream(screen);
      }
      setScreenSharing(true);
    } catch {
      // user cancelled
    }
  };

  const handleLeave = () => {
    leaveRoom();
    cleanup();
    localStream?.getTracks().forEach((t) => t.stop());
    navigate('/');
  };

  const copyInviteLink = async () => {
    const link = `${window.location.origin}/room/${roomId}`;
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="room-loading">
        <p>Joining room...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="room-error">
        <p>{error}</p>
        <button className="btn-primary" onClick={() => navigate('/')}>Back to lobby</button>
      </div>
    );
  }

  return (
    <div className="room-page">
      <header className="room-topbar">
        <div>
          <h2>{roomName}</h2>
          <div className="room-meta">
            Room ID: <strong>{roomId}</strong>
            <button type="button" className="btn-copy" onClick={copyInviteLink}>
              {copied ? 'Copied!' : 'Copy invite link'}
            </button>
          </div>
        </div>
        <div className="room-meta">
          {connected ? '🟢 Connected' : '🔴 Disconnected'} · {1 + remoteStreams.length} participant(s)
        </div>
      </header>

      <div className="room-body">
        <div className="room-main">
          <VideoGrid
            localStream={localStream}
            localUsername={user?.username || 'You'}
            remoteStreams={remoteStreams}
            videoEnabled={videoEnabled}
            audioEnabled={audioEnabled}
          />
          <div className="room-controls">
            <button
              className={`btn-icon ${!audioEnabled ? 'danger active' : ''}`}
              onClick={toggleAudio}
              title={audioEnabled ? 'Mute' : 'Unmute'}
            >
              {audioEnabled ? '🎤' : '🔇'}
            </button>
            <button
              className={`btn-icon ${!videoEnabled ? 'danger active' : ''}`}
              onClick={toggleVideo}
              title={videoEnabled ? 'Stop video' : 'Start video'}
            >
              {videoEnabled ? '📹' : '📷'}
            </button>
            <button
              className={`btn-icon ${screenSharing ? 'active' : ''}`}
              onClick={toggleScreenShare}
              title="Share screen"
            >
              🖥️
            </button>
            <button className="btn-danger leave-btn" onClick={handleLeave}>
              Leave
            </button>
          </div>
        </div>

        <aside className="room-sidebar">
          <div className="sidebar-tabs">
            <button
              className={sidebarTab === 'chat' ? 'active' : ''}
              onClick={() => setSidebarTab('chat')}
            >
              Chat
            </button>
            <button
              className={sidebarTab === 'whiteboard' ? 'active' : ''}
              onClick={() => setSidebarTab('whiteboard')}
            >
              Whiteboard
            </button>
          </div>
          <div className="sidebar-content">
            {sidebarTab === 'chat' ? (
              <>
                <Chat socket={socket} />
                <FileShare socket={socket} />
              </>
            ) : (
              <Whiteboard socket={socket} initialStrokes={whiteboardStrokes} />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
