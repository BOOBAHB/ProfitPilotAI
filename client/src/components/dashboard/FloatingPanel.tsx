import { useState, useRef, useCallback, ReactNode, useEffect, useMemo } from "react";
import { X, Minimize2, Maximize2, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";

interface FloatingPanelProps {
  children: ReactNode;
  title: string;
  icon?: ReactNode;
  defaultPosition?: { x: number; y: number };
  defaultSize?: { width: number; height: number };
  minSize?: { width: number; height: number };
  isOpen: boolean;
  onClose: () => void;
  className?: string;
  headerClassName?: string;
}

export function FloatingPanel({
  children,
  title,
  icon,
  defaultPosition,
  defaultSize = { width: 400, height: 500 },
  minSize = { width: 320, height: 300 },
  isOpen,
  onClose,
  className = "",
  headerClassName = "",
}: FloatingPanelProps) {
  const safeDefaultPosition = useMemo(() => {
    if (defaultPosition) return defaultPosition;
    if (typeof window !== 'undefined') {
      return { x: Math.max(50, (window.innerWidth - defaultSize.width) / 2), y: 100 };
    }
    return { x: 100, y: 100 };
  }, [defaultPosition, defaultSize.width]);

  const [position, setPosition] = useState(safeDefaultPosition);
  const [size, setSize] = useState(defaultSize);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef({ x: 0, y: 0, posX: 0, posY: 0 });
  const resizeStartRef = useRef({ x: 0, y: 0, width: 0, height: 0 });

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('input')) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      posX: position.x,
      posY: position.y,
    };
    e.preventDefault();
  }, [position]);

  const handleResizeMouseDown = useCallback((e: React.MouseEvent) => {
    setIsResizing(true);
    resizeStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      width: size.width,
      height: size.height,
    };
    e.preventDefault();
    e.stopPropagation();
  }, [size]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (isDragging) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      const newX = Math.max(0, Math.min(window.innerWidth - 100, dragStartRef.current.posX + dx));
      const newY = Math.max(0, Math.min(window.innerHeight - 50, dragStartRef.current.posY + dy));
      setPosition({ x: newX, y: newY });
    } else if (isResizing) {
      const dx = e.clientX - resizeStartRef.current.x;
      const dy = e.clientY - resizeStartRef.current.y;
      const newWidth = Math.max(minSize.width, resizeStartRef.current.width + dx);
      const newHeight = Math.max(minSize.height, resizeStartRef.current.height + dy);
      setSize({ width: newWidth, height: newHeight });
    }
  }, [isDragging, isResizing, minSize]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
    setIsResizing(false);
  }, []);

  useEffect(() => {
    if (isDragging || isResizing) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, isResizing, handleMouseMove, handleMouseUp]);

  useEffect(() => {
    if (!isOpen) {
      setIsDragging(false);
      setIsResizing(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      ref={panelRef}
      className={`fixed z-50 bg-card/95 backdrop-blur-xl border border-border/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col ${className} ${isDragging ? 'cursor-grabbing select-none' : ''}`}
      style={{
        left: position.x,
        top: position.y,
        width: size.width,
        height: isMinimized ? 48 : size.height,
        transition: isDragging || isResizing ? 'none' : 'box-shadow 0.2s',
      }}
    >
      <div
        className={`flex items-center justify-between px-4 py-3 border-b border-border/50 cursor-grab bg-gradient-to-r from-card to-transparent ${headerClassName}`}
        onMouseDown={handleMouseDown}
      >
        <div className="flex items-center gap-3">
          <GripVertical className="h-4 w-4 text-muted-foreground/50" />
          {icon && <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">{icon}</div>}
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 rounded-lg hover:bg-secondary"
            onClick={() => setIsMinimized(!isMinimized)}
          >
            {isMinimized ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 rounded-lg hover:bg-destructive/10 hover:text-destructive"
            onClick={onClose}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {!isMinimized && (
        <>
          <div className="flex-1 overflow-auto">
            {children}
          </div>
          <div
            className="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize"
            onMouseDown={handleResizeMouseDown}
          >
            <svg className="w-4 h-4 text-muted-foreground/30" viewBox="0 0 16 16">
              <path fill="currentColor" d="M14 14H10V10L14 14ZM14 10H12V8L14 10Z" />
            </svg>
          </div>
        </>
      )}
    </div>
  );
}
