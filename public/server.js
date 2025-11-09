// =============================
//      Chatroom Server
// =============================

const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serve static files (client.html, client.js, styles.css)
app.use(express.static(path.join(__dirname, "/")));

// =============================
//      Data Structures
// =============================
let rooms = [
  {
    name: "Lobby",
    isPrivate: false,
    password: null,
    creator: "System",
    users: []
  }
];

let users = {}; // socket.id -> username

// =============================
//      Socket.IO Logic
// =============================
io.on("connection", (socket) => {
  console.log("A user connected:", socket.id);

  // Send existing rooms list when user connects
  socket.emit("room_list", { rooms });

  // Set username for the current connection
  socket.on("set_username", (data) => {
    users[socket.id] = data.username;
    console.log(`Username set for ${socket.id}: ${data.username}`);
  });

  // Handle room creation
  socket.on("create_room", (data) => {
    const { roomName, isPrivate, password, creator } = data;

    // Check for duplicates
    if (rooms.some((r) => r.name === roomName)) {
      socket.emit("room_created", {
        success: false,
        message: "Room already exists!",
      });
      return;
    }

    // Add new room
    rooms.push({
      name: roomName,
      isPrivate: !!isPrivate,
      password: isPrivate ? password : null,
      creator,
      users: [],
    });

    console.log(`Room created: ${roomName}`);

    // Confirm to creator
    socket.emit("room_created", {
      success: true,
      roomName,
    });

    // Broadcast updated room list to all clients
    io.emit("room_list", { rooms });
  });

  // Handle joining rooms
  socket.on("join_room", (data) => {
    const { roomName, password } = data;
    const room = rooms.find((r) => r.name === roomName);

    if (!room) {
      socket.emit("error_message", { message: "Room not found!" });
      return;
    }

    if (room.isPrivate && room.password !== password) {
      socket.emit("error_message", { message: "Incorrect password." });
      return;
    }

    socket.join(roomName);
    room.users.push(users[socket.id]);
    socket.emit("joined_room", { roomName });
    console.log(`${users[socket.id]} joined room ${roomName}`);
  });

  // Handle incoming chat messages
  socket.on("message_to_server", (data) => {
    const username = users[socket.id] || "Anonymous";
    console.log(`Message from ${username}: ${data.message}`);

    // Broadcast to all users (for simplicity: global)
    io.emit("message_to_client", {
      username: username,
      message: data.message,
    });
  });

  // Handle disconnects
  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
    delete users[socket.id];
  });
});

// =============================
//      Start the Server
// =============================
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(` Server running on http://localhost:${PORT}`);
});
