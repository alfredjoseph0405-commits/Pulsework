import { io } from "socket.io-client";

const API_BASE = import.meta.env.VITE_API_URL ?? "";

export function connectRealtime() {
  return io(API_BASE || window.location.origin, {
    withCredentials: true,
  });
}
