import { useEffect, useRef } from 'react';
import type { RemoteStream } from '../hooks/useWebRTC';
import './VideoGrid.css';

interface VideoGridProps {
  localStream: MediaStream | null;
  localUsername: string;
  remoteStreams: RemoteStream[];
  videoEnabled: boolean;
  audioEnabled: boolean;
}

function VideoTile({
  stream,
  label,
  isLocal,
  videoEnabled,
}: {
  stream: MediaStream;
  label: string;
  isLocal?: boolean;
  videoEnabled?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  const showMuted = isLocal && !videoEnabled;

  return (
    <div className={`video-tile ${isLocal ? 'local' : ''} ${showMuted ? 'muted' : ''}`}>
      <video ref={videoRef} autoPlay playsInline muted={isLocal} />
      <span className="label">{label}{isLocal ? ' (You)' : ''}</span>
      {showMuted && <div className="muted-badge">📷</div>}
    </div>
  );
}

export default function VideoGrid({
  localStream,
  localUsername,
  remoteStreams,
  videoEnabled,
}: VideoGridProps) {
  return (
    <div className="video-grid">
      {localStream && (
        <VideoTile
          stream={localStream}
          label={localUsername}
          isLocal
          videoEnabled={videoEnabled}
        />
      )}
      {remoteStreams.map(({ socketId, username, stream }) => (
        <VideoTile key={socketId} stream={stream} label={username} />
      ))}
    </div>
  );
}
