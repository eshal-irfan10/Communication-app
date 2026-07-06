import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type { Participant } from '../types';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export interface RemoteStream {
  socketId: string;
  username: string;
  stream: MediaStream;
}

export function useWebRTC(socket: Socket | null, localStream: MediaStream | null) {
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const [remoteStreams, setRemoteStreams] = useState<RemoteStream[]>([]);
  const localStreamRef = useRef(localStream);
  localStreamRef.current = localStream;

  const updateRemoteStreams = useCallback(() => {
    const streams: RemoteStream[] = [];
    peersRef.current.forEach((pc, socketId) => {
      const receivers = pc.getReceivers();
      const tracks = receivers.map((r) => r.track).filter((t) => t.readyState === 'live');
      if (tracks.length > 0) {
        const stream = new MediaStream(tracks);
        const username = (pc as RTCPeerConnection & { _username?: string })._username || 'User';
        streams.push({ socketId, username, stream });
      }
    });
    setRemoteStreams(streams);
  }, []);

  const createPeerConnection = useCallback(
    (targetSocketId: string, username: string, isInitiator: boolean) => {
      if (peersRef.current.has(targetSocketId)) return;

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      (pc as RTCPeerConnection & { _username?: string })._username = username;
      peersRef.current.set(targetSocketId, pc);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate && socket) {
          socket.emit('ice-candidate', {
            targetSocketId,
            candidate: event.candidate,
          });
        }
      };

      pc.ontrack = () => {
        updateRemoteStreams();
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          pc.close();
          peersRef.current.delete(targetSocketId);
          updateRemoteStreams();
        }
      };

      if (isInitiator && socket) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer))
          .then(() => {
            socket.emit('offer', { targetSocketId, offer: pc.localDescription });
          })
          .catch(console.error);
      }
    },
    [socket, updateRemoteStreams]
  );

  const connectToParticipant = useCallback(
    (participant: Participant) => {
      createPeerConnection(participant.socketId, participant.username, true);
    },
    [createPeerConnection]
  );

  useEffect(() => {
    if (!socket) return;

    const onOffer = async (data: {
      offer: RTCSessionDescriptionInit;
      senderSocketId: string;
      senderUsername: string;
    }) => {
      createPeerConnection(data.senderSocketId, data.senderUsername, false);
      const pc = peersRef.current.get(data.senderSocketId);
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('answer', { targetSocketId: data.senderSocketId, answer });
    };

    const onAnswer = async (data: {
      answer: RTCSessionDescriptionInit;
      senderSocketId: string;
    }) => {
      const pc = peersRef.current.get(data.senderSocketId);
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
    };

    const onIceCandidate = async (data: {
      candidate: RTCIceCandidateInit;
      senderSocketId: string;
    }) => {
      const pc = peersRef.current.get(data.senderSocketId);
      if (!pc || !data.candidate) return;
      await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
    };

    const onUserJoined = (data: { socketId: string; userId: string; username: string }) => {
      createPeerConnection(data.socketId, data.username, false);
    };

    const onUserLeft = (data: { socketId: string }) => {
      const pc = peersRef.current.get(data.socketId);
      if (pc) {
        pc.close();
        peersRef.current.delete(data.socketId);
        updateRemoteStreams();
      }
    };

    socket.on('offer', onOffer);
    socket.on('answer', onAnswer);
    socket.on('ice-candidate', onIceCandidate);
    socket.on('user-joined', onUserJoined);
    socket.on('user-left', onUserLeft);

    return () => {
      socket.off('offer', onOffer);
      socket.off('answer', onAnswer);
      socket.off('ice-candidate', onIceCandidate);
      socket.off('user-joined', onUserJoined);
      socket.off('user-left', onUserLeft);
    };
  }, [socket, createPeerConnection, updateRemoteStreams]);

  useEffect(() => {
    peersRef.current.forEach((pc) => {
      const senders = pc.getSenders();
      senders.forEach((sender) => {
        if (sender.track?.kind === 'video' || sender.track?.kind === 'audio') {
          pc.removeTrack(sender);
        }
      });
      if (localStream) {
        localStream.getTracks().forEach((track) => {
          pc.addTrack(track, localStream);
        });
      }
    });
  }, [localStream]);

  const cleanup = useCallback(() => {
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    setRemoteStreams([]);
  }, []);

  return { remoteStreams, connectToParticipant, cleanup };
}
