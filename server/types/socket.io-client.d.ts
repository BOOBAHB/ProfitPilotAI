declare module 'socket.io-client' {
  export interface Socket {
    id: string;
    connected: boolean;
    disconnected: boolean;
    on(event: string, callback: (...args: any[]) => void): Socket;
    once(event: string, callback: (...args: any[]) => void): Socket;
    off(event: string, callback?: (...args: any[]) => void): Socket;
    emit(event: string, ...args: any[]): Socket;
    connect(): Socket;
    disconnect(): Socket;
    onAny?(callback: (event: string, ...args: any[]) => void): Socket;
  }

  export interface SocketOptions {
    path?: string;
    transports?: string[];
    query?: Record<string, string>;
    reconnection?: boolean;
    reconnectionAttempts?: number;
    reconnectionDelay?: number;
    reconnectionDelayMax?: number;
    timeout?: number;
    forceNew?: boolean;
  }

  export default function io(uri: string, options?: SocketOptions): Socket;
  export { Socket };
}
