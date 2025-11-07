/* * * * * * * * * * * * * * * * * * * *\
 *                                     *
 *                                     *
 *                                     *
 *                                     *
 *           static server             *
 *    (to get other js, css files)     *
 *                                     *
 *                                     *
 *                                     *
\* * * * * * * * * * * * * * * * * * * */


// Require the functionality we need to use:
const http = require('http'),
      url  = require('url'),
      mime = require('mime'),
      path = require('path'),
      fs   = require('fs');

const port = 3456;
const STATIC_DIRECTORY_NAME = "public";

// Make a simple fileserver for all of our static content.
// Everything underneath <STATIC DIRECTORY NAME> will be served.
const server = http.createServer(function(req, resp) {
	let pathname = url.parse(req.url).pathname;
    if (pathname === "/") {
        pathname = "/client.html"; // default to our html page
    }

    let filename = path.join(__dirname, STATIC_DIRECTORY_NAME, pathname);
	
    fs.access(filename, fs.constants.F_OK, (err) => {
        if(err) {
            // File does not exist
            resp.writeHead(404, {
                "Content-Type": "text/plain"
            });
            resp.write("Requested file not found: "+filename);
            resp.end();
            return;
        }

        fs.readFile(filename, function(err, data) {
            if (err) {
                // File exists but is not readable (permissions issue?)
                resp.writeHead(500, {
                    "Content-Type": "text/plain"
                });
                resp.write("Internal server error: could not read file");
                resp.end();
                return;
            }
            
            // File exists and is readable
            let mimetype = mime.getType(filename);
            resp.writeHead(200, {
                "Content-Type": mimetype
            });
            resp.write(data);
            resp.end();
            return;
        });
    });    
});




/* * * * * * * * * * * * * * * * * * * *\
 *                                     *
 *                                     *
 *                                     *
 *                                     *
 *           dynamic stuff             *
 *             (chatting)              *
 *                                     *
 *                                     *
 *                                     *
\* * * * * * * * * * * * * * * * * * * */

server.listen(port);

// Import Socket.IO and pass our HTTP server object to it.
const socketio = require("socket.io");

const io = socketio(server, {
    wsEngine: 'ws'
});

// Room object (room type, password, creator, users, banned users)
const rooms = {
    "Lobby": {
        isPrivate: false,
        password: null,
        creator: "system",
        users: new Set(),
        bannedUsers: new Set()
    }
};

// Store socket to username mapping
const socketToUsername = new Map();
const socketToRoom = new Map();

io.sockets.on("connection", function (socket) {
    // Send initial room list
    sendRoomList();
    
    // Handle username setting
    socket.on("set_username", function(data) {
        socketToUsername.set(socket.id, data.username);
        console.log(`User ${data.username} connected`);
    });
    
    // Handle create room
    socket.on("create_room", function(data) {
        console.log("Received create_room request:", data);
        const { roomName, isPrivate, password, creator } = data;
        
        // Validate room name
        if (!roomName || roomName.trim() === "") {
            socket.emit("room_created", {
                success: false,
                message: "Room name cannot be empty"
            });
            return;
        }
        
        // Check if room already exists
        if (rooms[roomName]) {
            socket.emit("room_created", {
                success: false,
                message: "Room already exists"
            });
            return;
        }
        
        // Create room
        rooms[roomName] = {
            isPrivate: isPrivate,
            password: password,
            creator: creator,
            users: new Set(),
            bannedUsers: new Set()
        };
        
        console.log(`Room "${roomName}" created by ${creator}`);
        console.log("All rooms:", Object.keys(rooms));
        
        // Notify creator
        socket.emit("room_created", {
            success: true,
            roomName: roomName
        });
        
        // Broadcast updated room list
        sendRoomList();
    });
    
    // Handle messages
    socket.on("message_to_server", function (data) {
        const username = socketToUsername.get(socket.id) || "Anonymous";
        const currentRoom = socketToRoom.get(socket.id) || "Lobby";
        
        console.log(`${username} in ${currentRoom}: ${data.message}`);
        
        // Broadcast message to everyone in same room
        io.to(currentRoom).emit("message_to_client", {
            username: username,
            message: data.message
        });
    });
    
    // Handle disconnect
    socket.on("disconnect", function() {
        const username = socketToUsername.get(socket.id);
        const currentRoom = socketToRoom.get(socket.id);
        
        if (username && currentRoom && rooms[currentRoom]) {
            rooms[currentRoom].users.delete(username);
            io.to(currentRoom).emit("message_to_client", {
                username: "System",
                message: `${username} left the room`
            });
        }
        
        socketToUsername.delete(socket.id);
        socketToRoom.delete(socket.id);
        console.log("User disconnected");
    });
});

// Helper function: send room list to all clients
function sendRoomList() {
    const roomList = Object.keys(rooms).map(roomName => ({
        name: roomName,
        isPrivate: rooms[roomName].isPrivate,
        userCount: rooms[roomName].users.size
    }));
    
    console.log("Broadcasting room list:", roomList);
    io.sockets.emit("room_list", { rooms: roomList });
}