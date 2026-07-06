import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type { WhiteboardStroke } from '../types';
import './Whiteboard.css';

interface WhiteboardProps {
  socket: Socket | null;
  initialStrokes: WhiteboardStroke[];
}

export default function Whiteboard({ socket, initialStrokes }: WhiteboardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastPosRef = useRef({ x: 0, y: 0 });
  const [color, setColor] = useState('#1a1a2e');
  const [lineWidth, setLineWidth] = useState(3);
  const strokesRef = useRef<WhiteboardStroke[]>([...initialStrokes]);

  const getCtx = () => canvasRef.current?.getContext('2d') ?? null;

  const drawStroke = useCallback((stroke: WhiteboardStroke) => {
    const ctx = getCtx();
    if (!ctx) return;
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.lineWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(stroke.x0, stroke.y0);
    ctx.lineTo(stroke.x1, stroke.y1);
    ctx.stroke();
  }, []);

  const redrawAll = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = getCtx();
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    strokesRef.current.forEach(drawStroke);
  }, [drawStroke]);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = canvas?.parentElement;
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    canvas.width = rect.width - 16;
    canvas.height = rect.height - 16;
    redrawAll();
  }, [redrawAll]);

  useEffect(() => {
    strokesRef.current = [...initialStrokes];
    redrawAll();
  }, [initialStrokes, redrawAll]);

  useEffect(() => {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    return () => window.removeEventListener('resize', resizeCanvas);
  }, [resizeCanvas]);

  useEffect(() => {
    if (!socket) return;

    const onDraw = (stroke: WhiteboardStroke) => {
      strokesRef.current.push(stroke);
      drawStroke(stroke);
    };

    const onClear = () => {
      strokesRef.current = [];
      const ctx = getCtx();
      const canvas = canvasRef.current;
      if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
    };

    socket.on('whiteboard-draw', onDraw);
    socket.on('whiteboard-clear', onClear);
    return () => {
      socket.off('whiteboard-draw', onDraw);
      socket.off('whiteboard-clear', onClear);
    };
  }, [socket, drawStroke]);

  const getPos = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  const startDraw = (e: React.MouseEvent | React.TouchEvent) => {
    drawingRef.current = true;
    lastPosRef.current = getPos(e);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!drawingRef.current) return;
    const pos = getPos(e);
    const stroke: WhiteboardStroke = {
      x0: lastPosRef.current.x,
      y0: lastPosRef.current.y,
      x1: pos.x,
      y1: pos.y,
      color,
      lineWidth,
    };
    drawStroke(stroke);
    strokesRef.current.push(stroke);
    socket?.emit('whiteboard-draw', stroke);
    lastPosRef.current = pos;
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearBoard = () => {
    strokesRef.current = [];
    const ctx = getCtx();
    const canvas = canvasRef.current;
    if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
    socket?.emit('whiteboard-clear');
  };

  return (
    <div className="whiteboard-panel">
      <div className="whiteboard-toolbar">
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} title="Color" />
        <input
          type="range"
          min={1}
          max={20}
          value={lineWidth}
          onChange={(e) => setLineWidth(Number(e.target.value))}
          title="Brush size"
        />
        <button className="btn-secondary" onClick={clearBoard}>
          Clear
        </button>
      </div>
      <div className="whiteboard-canvas-wrap">
        <canvas
          ref={canvasRef}
          onMouseDown={startDraw}
          onMouseMove={draw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={draw}
          onTouchEnd={endDraw}
        />
      </div>
    </div>
  );
}
