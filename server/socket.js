// Authenticates Socket.IO connections and delivers private user-room events.
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import User from "./models/User.js";
import { getJwtSecret } from "./middleware/authMiddleware.js";

let socketServer;

export function configureSocketServer(httpServer, allowedOrigins) {
  socketServer = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ["GET", "POST"],
    },
  });

  socketServer.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== "string") return next(new Error("Authentication required."));

    let secret;
    try {
      secret = getJwtSecret();
    } catch (error) {
      return next(error);
    }

    let claims;
    try {
      claims = jwt.verify(token, secret);
    } catch {
      return next(new Error("The access token is invalid or expired."));
    }
    if (typeof claims !== "object" || typeof claims.sub !== "string") {
      return next(new Error("The access token is invalid or expired."));
    }

    try {
      const user = await User.findById(claims.sub).select("_id");
      if (!user) return next(new Error("The account associated with this token no longer exists."));
      socket.data.userId = user._id.toString();
      return next();
    } catch (error) {
      return next(error);
    }
  });

  socketServer.on("connection", (socket) => {
    socket.join(`user:${socket.data.userId}`);
  });

  return socketServer;
}

export function emitUserNotification(userId, notification) {
  if (!socketServer) throw new Error("Socket.IO server has not been configured.");
  socketServer.to(`user:${userId}`).emit("notification", {
    _id: notification._id.toString(),
    requestId: notification.requestId.toString(),
    type: notification.type,
    title: notification.title,
    message: notification.message,
    readAt: notification.readAt ?? null,
    createdAt: notification.createdAt,
  });
}
