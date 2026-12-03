import { io } from "socket.io-client";
import { API_URL, getToken } from "./api";

// Same contract as the web: the JWT travels in the handshake auth payload.
export function createSocket() {
  return io(API_URL, {
    auth: { token: getToken() },
    transports: ["websocket", "polling"],
  });
}
