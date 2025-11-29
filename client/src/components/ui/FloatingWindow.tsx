import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Minus, Maximize2, Minimize2, X, GripVertical } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FloatingWindowProps {
  id: string;
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  defaultPosition?: { x: number; y: number };
  defaultSize?: { width: number; height: number };
  minSize?: { width: number; height: number };
  onClose?: () => void;
  onMinimize?: () => void;
  isVisible?: boolean;
  isMinimized?: boolean;
  zIndex?: number;
  onFocus?: () => void;
  accentColor?: string;
  className?: string;
}

export function FloatingWindow({
  id,
  title,
  icon,
  children,
  defaultPosition = { x: 100, y: 100 },
  defaultSize = { width: 400, height: 300 },
  minSize = { width: 280, height: 200 },
  onClose,
  onMinimize,
  isVisible = true,
  isMinimized = false,
  zIndex = 10,
  onFocus,
  accentColor = 'cyan',
  className,
}: FloatingWindowProps) {
  const [position, setPosition] = useState(defaultPosition);
  const [size, setSize] = useState(defaultSize);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [prevState, setPrevState] = useState({ position: defaultPosition, size: defaultSize });
  
  const windowRef = useRef<HTMLDivElement>(null);
  const dragOffset = useRef({ x: 0, y: 0 });
  const resizeStart = useRef({ x: 0, y: 0, width: 0, height: 0 });

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (isMaximized) return;
    onFocus?.();
    setIsDragging(true);
    dragOffset.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    };
  }, [position, isMaximized, onFocus]);

  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    if (isMaximized) return;
    e.stopPropagation();
    onFocus?.();
    setIsResizing(true);
    resizeStart.current = {
      x: e.clientX,
      y: e.clientY,
      width: size.width,
      height: size.height,
    };
  }, [size, isMaximized, onFocus]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        const newX = Math.max(0, Math.min(window.innerWidth - 100, e.clientX - dragOffset.current.x));
        const newY = Math.max(0, Math.min(window.innerHeight - 50, e.clientY - dragOffset.current.y));
        setPosition({ x: newX, y: newY });
      }
      if (isResizing) {
        const deltaX = e.clientX - resizeStart.current.x;
        const deltaY = e.clientY - resizeStart.current.y;
        setSize({
          width: Math.max(minSize.width, resizeStart.current.width + deltaX),
          height: Math.max(minSize.height, resizeStart.current.height + deltaY),
        });
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      setIsResizing(false);
    };

    if (isDragging || isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, isResizing, minSize]);

  const handleMaximize = () => {
    if (isMaximized) {
      setPosition(prevState.position);
      setSize(prevState.size);
    } else {
      setPrevState({ position, size });
      setPosition({ x: 0, y: 0 });
      setSize({ width: window.innerWidth, height: window.innerHeight - 60 });
    }
    setIsMaximized(!isMaximized);
  };

  if (!isVisible) return null;

  const accentColors: Record<string, string> = {
    cyan: 'from-cyan-500/20 to-cyan-600/10 border-cyan-500/30',
    orange: 'from-orange-500/20 to-orange-600/10 border-orange-500/30',
    purple: 'from-purple-500/20 to-purple-600/10 border-purple-500/30',
    green: 'from-green-500/20 to-green-600/10 border-green-500/30',
    amber: 'from-amber-500/20 to-amber-600/10 border-amber-500/30',
    blue: 'from-blue-500/20 to-blue-600/10 border-blue-500/30',
  };

  const headerAccent = accentColors[accentColor] || accentColors.cyan;

  return (
    <div
      ref={windowRef}
      className={cn(
        "fixed bg-card/95 backdrop-blur-xl rounded-lg border border-border/50 shadow-2xl overflow-hidden flex flex-col",
        isDragging && "cursor-grabbing select-none",
        isResizing && "select-none",
        className
      )}
      style={{
        left: position.x,
        top: position.y,
        width: isMinimized ? size.width : size.width,
        height: isMinimized ? 40 : size.height,
        zIndex,
      }}
      onClick={onFocus}
      data-testid={`floating-window-${id}`}
    >
      {/* Window Header */}
      <div
        className={cn(
          "h-10 flex items-center justify-between px-3 cursor-grab bg-gradient-to-r border-b",
          headerAccent,
          isDragging && "cursor-grabbing"
        )}
        onMouseDown={handleMouseDown}
      >
        <div className="flex items-center gap-2">
          <GripVertical className="h-3.5 w-3.5 text-muted-foreground/50" />
          {icon && <span className="text-muted-foreground">{icon}</span>}
          <span className="text-xs font-semibold text-foreground uppercase tracking-wide">{title}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={(e) => { e.stopPropagation(); onMinimize?.(); }}
            className="h-6 w-6 rounded flex items-center justify-center hover:bg-white/10 transition-colors"
            data-testid={`button-minimize-${id}`}
          >
            <Minus className="h-3 w-3 text-muted-foreground" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); handleMaximize(); }}
            className="h-6 w-6 rounded flex items-center justify-center hover:bg-white/10 transition-colors"
            data-testid={`button-maximize-${id}`}
          >
            {isMaximized ? (
              <Minimize2 className="h-3 w-3 text-muted-foreground" />
            ) : (
              <Maximize2 className="h-3 w-3 text-muted-foreground" />
            )}
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onClose?.(); }}
            className="h-6 w-6 rounded flex items-center justify-center hover:bg-red-500/20 transition-colors"
            data-testid={`button-close-${id}`}
          >
            <X className="h-3 w-3 text-muted-foreground hover:text-red-400" />
          </button>
        </div>
      </div>

      {/* Window Content */}
      {!isMinimized && (
        <div className="flex-1 overflow-auto">
          {children}
        </div>
      )}

      {/* Resize Handle */}
      {!isMinimized && !isMaximized && (
        <div
          className="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize group"
          onMouseDown={handleResizeStart}
        >
          <div className="absolute bottom-1 right-1 w-2 h-2 border-b-2 border-r-2 border-muted-foreground/30 group-hover:border-muted-foreground/60 transition-colors" />
        </div>
      )}
    </div>
  );
}

// Window Manager Hook for managing multiple floating windows
export interface WindowState {
  id: string;
  isVisible: boolean;
  isMinimized: boolean;
  zIndex: number;
}

export function useWindowManager(windowIds: string[]) {
  const [windows, setWindows] = useState<Record<string, WindowState>>(() => {
    // Try to load from localStorage
    const saved = localStorage.getItem('quantum-window-states');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // ignore
      }
    }
    // Default state - all windows visible
    return windowIds.reduce((acc, id) => ({
      ...acc,
      [id]: { id, isVisible: true, isMinimized: false, zIndex: 10 },
    }), {});
  });

  const [topZIndex, setTopZIndex] = useState(20);

  const toggleWindow = useCallback((id: string) => {
    setWindows(prev => ({
      ...prev,
      [id]: { ...prev[id], isVisible: !prev[id]?.isVisible },
    }));
  }, []);

  const showWindow = useCallback((id: string) => {
    setWindows(prev => ({
      ...prev,
      [id]: { ...prev[id], isVisible: true, isMinimized: false },
    }));
  }, []);

  const hideWindow = useCallback((id: string) => {
    setWindows(prev => ({
      ...prev,
      [id]: { ...prev[id], isVisible: false },
    }));
  }, []);

  const minimizeWindow = useCallback((id: string) => {
    setWindows(prev => ({
      ...prev,
      [id]: { ...prev[id], isMinimized: !prev[id]?.isMinimized },
    }));
  }, []);

  const focusWindow = useCallback((id: string) => {
    setTopZIndex(prev => prev + 1);
    setWindows(prev => ({
      ...prev,
      [id]: { ...prev[id], zIndex: topZIndex + 1 },
    }));
  }, [topZIndex]);

  const saveWindowStates = useCallback(() => {
    localStorage.setItem('quantum-window-states', JSON.stringify(windows));
  }, [windows]);

  const getWindowState = useCallback((id: string): WindowState => {
    return windows[id] || { id, isVisible: true, isMinimized: false, zIndex: 10 };
  }, [windows]);

  const setWindowVisibility = useCallback((id: string, visible: boolean) => {
    setWindows(prev => ({
      ...prev,
      [id]: { ...prev[id], isVisible: visible },
    }));
  }, []);

  return {
    windows,
    toggleWindow,
    showWindow,
    hideWindow,
    minimizeWindow,
    focusWindow,
    saveWindowStates,
    getWindowState,
    setWindowVisibility,
  };
}
