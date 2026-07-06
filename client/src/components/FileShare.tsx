import { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import './FileShare.css';

const CHUNK_SIZE = 48 * 1024;

interface ReceivedFile {
  id: string;
  name: string;
  type: string;
  url: string;
  from: string;
}

interface IncomingFile {
  id: string;
  name: string;
  type: string;
  from: string;
  chunks: string[];
  totalChunks: number;
}

interface FileShareProps {
  socket: Socket | null;
}

export default function FileShare({ socket }: FileShareProps) {
  const [receivedFiles, setReceivedFiles] = useState<ReceivedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState('');
  const incomingRef = useRef<Map<string, IncomingFile>>(new Map());

  useEffect(() => {
    if (!socket) return;

    const onFileShare = (data: {
      fileId: string;
      fileName: string;
      fileType: string;
      chunk: string;
      chunkIndex: number;
      totalChunks: number;
      senderUsername: string;
    }) => {
      let incoming = incomingRef.current.get(data.fileId);
      if (!incoming) {
        incoming = {
          id: data.fileId,
          name: data.fileName,
          type: data.fileType,
          from: data.senderUsername,
          chunks: new Array(data.totalChunks).fill(''),
          totalChunks: data.totalChunks,
        };
        incomingRef.current.set(data.fileId, incoming);
      }
      incoming.chunks[data.chunkIndex] = data.chunk;

      const received = incoming.chunks.filter(Boolean).length;
      setProgress(`Receiving ${data.fileName}: ${received}/${data.totalChunks}`);

      if (received === data.totalChunks) {
        const base64 = incoming.chunks.join('');
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: data.fileType });
        const url = URL.createObjectURL(blob);
        setReceivedFiles((prev) => [
          ...prev,
          { id: data.fileId, name: data.fileName, type: data.fileType, url, from: data.senderUsername },
        ]);
        incomingRef.current.delete(data.fileId);
        setProgress('');
      }
    };

    socket.on('file-share', onFileShare);
    return () => { socket.off('file-share', onFileShare); };
  }, [socket]);

  const sendFile = async (file: File) => {
    if (!socket) return;
    setUploading(true);
    const fileId = crypto.randomUUID();
    const totalChunks = Math.ceil(file.size / CHUNK_SIZE);

    const reader = new FileReader();
    reader.onload = async () => {
      const buffer = reader.result as ArrayBuffer;
      const bytes = new Uint8Array(buffer);

      for (let i = 0; i < totalChunks; i++) {
        const slice = bytes.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
        let binary = '';
        for (let j = 0; j < slice.length; j++) binary += String.fromCharCode(slice[j]);
        const chunk = btoa(binary);

        socket.emit('file-share', {
          fileName: file.name,
          fileType: file.type,
          fileSize: file.size,
          chunk,
          chunkIndex: i,
          totalChunks,
          fileId,
        });
        setProgress(`Sending ${file.name}: ${i + 1}/${totalChunks}`);
      }
      setUploading(false);
      setProgress('');
    };
    reader.readAsArrayBuffer(file);
  };

  return (
    <div className="file-share-panel">
      <h4>File sharing</h4>
      <div className="file-share-actions">
        <label className="btn-secondary">
          {uploading ? 'Sending...' : 'Send file'}
          <input
            type="file"
            hidden
            disabled={uploading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) sendFile(file);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      {progress && <p className="file-progress">{progress}</p>}
      {receivedFiles.length > 0 && (
        <div className="file-list">
          {receivedFiles.map((f) => (
            <div key={f.id} className="file-item">
              <span>{f.name} <small>(from {f.from})</small></span>
              <a href={f.url} download={f.name}>Download</a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
