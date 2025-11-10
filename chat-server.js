/* * * * * * * * * * * * * * * * * * * *\
 *                                     *
 *                                     *
 *           static server             *
 *    (to get other js, css files)     *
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
 *           dynamic stuff             *
 *             (chatting)              *
 *                                     *
 *                                     *
\* * * * * * * * * * * * * * * * * * * */

server.listen(port);

// Import Socket.IO and pass our HTTP server object to it.
const socketio = require("socket.io");

const io = socketio(server, {
    wsEngine: 'ws'
});

// Room object
const rooms = {};
const globalUsers = new Set();

// Store socket to username mapping
const usernameToSocket = new Map();
const socketToUsername = new Map();
const socketToRoom = new Map();

io.sockets.on("connection", function (socket) {
    console.log("A new user connected to the server");

    // If a user disconnects, make them enter a username again when reconnecting
    socket.emit("initialize_page");

    // Send initial room list and user list
    sendRoomList();
    sendGlobalUserList();

    // Give client updated list of global users
    HandleGetAllUsers(socket);
    
    HandleSetUsername(socket);

    HandleCreateRoom(socket);
    HandleJoinRoom(socket);
    HandleDeleteRoom(socket);

    HandleKickUser(socket);
    HandleBanUser(socket);
    HandleUnbanUser(socket);

    HandleMessageToRoom(socket);
    HandlePrivateMessage(socket);

    HandleShareRoomPermissions(socket);
    HandleSendRoomInvite(socket);
    HandleAcceptRoomInvite(socket);
    
    HandleDisconnect(socket);
});

/* * * * * * * * * * * * * * * * * * * *\
 *                                     *
 *        Dynamic Functionality        *
 *            (per socket)             *
 *                                     *
\* * * * * * * * * * * * * * * * * * * */

// Handle username setting
function HandleSetUsername(socket) {
    // Check unique username
    socket.on("check_username_unique", function(data) {
        socket.emit("unique_username_response", {usernameTaken : globalUsers.has(data.username)})
    });
    // set if unique
    socket.on("set_username", function(data) {
        socketToUsername.set(socket.id, data.username);
        usernameToSocket.set(data.username, socket.id);
        globalUsers.add(data.username);
        sendGlobalUserList()
    });
}
    
function HandleCreateRoom(socket) {
    socket.on("create_room", function(data) {
        const { roomName, isPrivate, password, creator, allowSharing } = data;
        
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
            bannedUsers: new Set(),
            allowSharing: allowSharing || false
        };
                
        // Notify creator
        socket.emit("room_created", {
            success: true,
            roomName: roomName
        });
        
        // Broadcast updated room list
        sendRoomList();
    });
}
    
function HandleJoinRoom(socket) {
    socket.on("join_room", function(data) {
        const { roomName, password } = data;
        const username = socketToUsername.get(socket.id);

        // Check if room exists
        if (!rooms[roomName]) {
            socket.emit("join_room_response", {
                success: false,
                message: "Room does not exist"
            });
            return;
        }
        
        // Check if user is banned
        if (rooms[roomName].bannedUsers.has(username)) {
            socket.emit("join_room_response", {
                success: false,
                message: "You are banned from this room"
            });
            return;
        }
        
        // Check password for private rooms
        if (rooms[roomName].isPrivate && rooms[roomName].password !== password) {
            socket.emit("join_room_response", {
                success: false,
                message: "Incorrect password"
            });
            return;
        }
        
        // Leave current room if in one
        const currentRoom = socketToRoom.get(socket.id);
        if (currentRoom) {
            socket.leave(currentRoom);
            if (rooms[currentRoom]) {
                rooms[currentRoom].users.delete(username);
            }
            io.to(currentRoom).emit("message_to_client", {
                username: "System",
                message: `${username} left the room`
            });
            // update active users in room
            sendUserList(currentRoom);
        }
        
        // Join new room
        socket.join(roomName);
        socketToRoom.set(socket.id, roomName);
        rooms[roomName].users.add(username);
        
        console.log(`${username} joined ${roomName}`);
        
        // Notify user of successful join
        socket.emit("join_room_response", {
            success: true,
            roomName: roomName
        });
        
        // Notify room of new user
        io.to(roomName).emit("message_to_client", {
            username: "System",
            message: `${username} joined the room`
        });

        // update active users in room
        sendUserList(roomName);
        
        // Send updated room list to all clients
        sendRoomList();

        
    });
}

function HandleDeleteRoom(socket) {
    socket.on("delete_room", function(data) {
        const { roomName, creator } = data;
        
        // only let room creator delete the room
        const room = rooms[roomName];
        if (!room || room.creator !== creator) {
            socket.emit("error_message", { message: "Permission denied" });
            return;
        }
                
        // Notify everyone and remove them from room
        io.emit("join_room_response", {
            success: false,
            message: `The room ${roomName} was deleted`,
            failureReason: "room_delete",
            roomName: roomName
        });
        delete rooms[roomName];
        console.log(`The room ${roomName} was deleted`);
        sendRoomList();
    });
}

function HandleKickUser(socket) {
    socket.on("kick_user", function(data) {
        const { targetUsername, roomName } = data;
        const adminUsername = socketToUsername.get(socket.id);
        
        // only let room creator kick people out
        const room = rooms[roomName];
        if (!room || room.creator !== adminUsername) {
            socket.emit("error_message", { message: "Permission denied" });
            return;
        }
        
        // get target's socket so you can make them leave
        const targetSocketId = usernameToSocket.get(targetUsername);
        if (!targetSocketId) {
            socket.emit("error_message", { message: "Target user not found" });
            return;
        }
        const targetSocket = io.sockets.connected[targetSocketId];
        
        if (targetSocket) {
            targetSocket.leave(roomName); 

            room.users.delete(targetUsername);
            socketToRoom.delete(targetSocketId);
            
            // notifications
            io.to(roomName).emit("message_to_client", {
                username: "System",
                message: `${targetUsername} was kicked by ${adminUsername}`
            });
            targetSocket.emit("join_room_response", {
                success: false,
                message: `You were kicked from ${roomName}`,
                failureReason: "kick"
            });

            sendUserList(roomName);
        }
    });
}

function HandleBanUser(socket) {
    socket.on("ban_user", function(data) {
        const { targetUsername, roomName } = data;
        const adminUsername = socketToUsername.get(socket.id);
        
        // only let room creator ban people
        const room = rooms[roomName];
        if (!room || room.creator !== adminUsername) {
            socket.emit("error_message", { message: "Permission denied" });
            return;
        }
        
        if (targetUsername === adminUsername) {
            socket.emit("error_message", { message: "You can't ban yourself" });
            return;
        }
        room.bannedUsers.add(targetUsername);

        // get target's socket so you can make them leave
        const targetSocketId = usernameToSocket.get(targetUsername);
        if (!targetSocketId) {
            socket.emit("error_message", { message: "Target user not found" });
            return;
        }
        const targetSocket = io.sockets.connected[targetSocketId];
        
        if (targetSocket) {
            targetSocket.leave(roomName); 

            room.users.delete(targetUsername);
            socketToRoom.delete(targetSocketId);
            
            // notifications
            io.to(roomName).emit("message_to_client", {
                username: "System",
                message: `${targetUsername} was banned by ${adminUsername}`
            });
            targetSocket.emit("join_room_response", {
                success: false,
                message: `You were banned from ${roomName}`,
                failureReason: "ban"
            });

            sendUserList(roomName);
        }
    });
}

function HandleUnbanUser(socket) {
    socket.on("unban_user", function(data) {
        const { targetUsername, roomName } = data;
        const adminUsername = socketToUsername.get(socket.id);
        
        // only let room creator unban people
        const room = rooms[roomName];
        if (!room || room.creator !== adminUsername) {
            socket.emit("error_message", { message: "Permission denied" });
            return;
        }
        
        room.bannedUsers.delete(targetUsername);

        // get target's socket so you can let them know they're unbanned
        const targetSocketId = usernameToSocket.get(targetUsername);
        if (!targetSocketId) {
            socket.emit("error_message", { message: "Target user not found" });
            return;
        }
        const targetSocket = io.sockets.connected[targetSocketId];
        
        if (targetSocket) {
            
            // notifications
            io.to(roomName).emit("message_to_client", {
                username: "System",
                message: `${targetUsername} was unbanned by ${adminUsername}`
            });
            targetSocket.emit("unban_message", {
                message: `You were unbanned from ${roomName}`
            });

            // remove them from html-displayed banned users list
            sendUserList(roomName);
        }
    });
}



function HandleMessageToRoom(socket) {
    socket.on("message_to_server", function (data) {
        const username = socketToUsername.get(socket.id) || "Anonymous";
        const currentRoom = socketToRoom.get(socket.id);
        
        // User needs to be in room first
        if (!currentRoom) {
            socket.emit("error_message", { message: "You must join a room first!" });
            return;
        }
        
        console.log(`${username} in ${currentRoom}: ${data.message}`);
                
        // Broadcast message to everyone in same room
        io.to(currentRoom).emit("message_to_client", {
            username: username,
            message: data.message
        });
    });
}

function HandlePrivateMessage(socket) {
    socket.on("send_private_msg", function(data) {
        const senderUsername = socketToUsername.get(socket.id);
        const { recipientUsername, message } = data;
        
        const recipientSocketId = usernameToSocket.get(recipientUsername);

        if (!recipientSocketId) {
            // send error back to sender if recipient offline
            socket.emit("error_message", { 
                message: `User ${recipientUsername} is not online.` 
            });
            return;
        }

        const msgInfo = {
            sender: senderUsername,
            recipient: recipientUsername,
            message: message
        };

        // send to recipient
        io.to(recipientSocketId).emit("private_message_to_client", msgInfo);
        // send copy back to sender so they see it in their chatlog
        socket.emit("private_message_to_client", msgInfo); 
    });
}

function HandleShareRoomPermissions(socket) {
    //Handle sharing room permissions
    socket.on("share_room_permissions", function(data) {
        const {roomName} = data;
        const username = socketToUsername.get(socket.id);
        
        const room = rooms[roomName];
        // Check if room exists
        if (!rooms) {
            socket.emit("join_room_response", {
                success: false,
                message: "Error: Room does not exist"
            });
            return;
        }
        
        // Only room creator can allow sharing
        if (room.creator !== username) {
            socket.emit("join_room_response", {
                success: false,
                message: "Only creator can change room sharing permissions"
            });
            return;
        }
        
        // Change permissions
        room.allowSharing = !room.allowSharing;
        
        socket.emit("success_message", { 
            message: `Room sharing ${room.allowSharing ? 'enabled' : 'disabled'}` 
        });
        
        // Update all users in the room about the new setting
        sendUserList(roomName);
    });
}

function HandleSendRoomInvite(socket) {
    socket.on("send_invite", function(data) {
        const {targetUsername, roomName} = data;
        const senderUsername = socketToUsername.get(socket.id);
        
        const room = rooms[roomName];
        // Check if room exists
        if (!room) {
            socket.emit("join_room_response", {
                success: false,
                message: "Error: Room does not exist"
            });
            return;
        }
        
        // Check if user is banned
        if (room.bannedUsers.has(targetUsername)) {
            socket.emit("join_room_response", {
                success: false,
                message: "You cannot invite a banned user to this room"
            });
            return;
        }
        
        // Only creator can share room unless creator gives permission
        //need boolean check
        const isCreator = room.creator === senderUsername;
        const canShare = room.allowSharing && room.users.has(senderUsername);
        if (!isCreator && !canShare) {
            socket.emit("join_room_response", {
                success: false,
                message: "You do not have permission to share the room"
            });
            return;
        }
        
        const targetSocketId = usernameToSocket.get(targetUsername);
        if (!targetSocketId) {
            socket.emit("error_message", { message: "Target user not found" });
            return;
        }
        
        // Send invite to target user
        io.to(targetSocketId).emit("receive_invite", {
            roomName: roomName,
            inviterUsername: senderUsername,
            isPrivate: room.isPrivate
        });
        
        socket.emit("success_message", { message: `Invite sent to ${targetUsername}` });
    });
}

// TODO get rid of this function
function HandleGetAllUsers(socket) {
    socket.on("get_all_users", function() {
        sendGlobalUserList();
    });
}
    
function HandleAcceptRoomInvite(socket) {
    socket.on("accept_invite", function(data) {
        const { roomName } = data;
        const username = socketToUsername.get(socket.id);
        
        const room = rooms[roomName];
        // Check if room exists
        if (!room) {
            socket.emit("join_room_response", {
                success: false,
                message: "Error: Room does not exist"
            });
            return;
        }
        
        // Check if user is banned
        if (room.bannedUsers.has(username)) {
            socket.emit("join_room_response", {
                success: false,
                message: "You are banned from this room"
            });
            return;
        }
        
        // Leave current room
        const currentRoom = socketToRoom.get(socket.id);
        if (currentRoom) {
            socket.leave(currentRoom);
            if (rooms[currentRoom]) {
                rooms[currentRoom].users.delete(username);
            }
            io.to(currentRoom).emit("message_to_client", {
                username: "System",
                message: `${username} left the room`
            });
            sendUserList(currentRoom);
        }

        // Join new room (no password check needed - it's an invite!)
        socket.join(roomName);
        socketToRoom.set(socket.id, roomName);
        rooms[roomName].users.add(username);
        
        socket.emit("join_room_response", {
            success: true,
            roomName: roomName
        });

        // Notify room
        io.to(roomName).emit("message_to_client", {
            username: "System",
            message: `${username} joined the room (via invite)`
        });
        
        sendUserList(roomName);
        sendRoomList();
    });
}

function HandleDisconnect(socket) {
    socket.on("disconnect", function() {
        const username = socketToUsername.get(socket.id);
        const currentRoom = socketToRoom.get(socket.id);
        
        if (username && currentRoom && rooms[currentRoom]) {
            rooms[currentRoom].users.delete(username);
            io.to(currentRoom).emit("message_to_client", {
                username: "System",
                message: `${username} left the room`
            });
            // update active users in room
            sendUserList(currentRoom);
        }
        globalUsers.delete(username);
        usernameToSocket.delete(username);
        socketToUsername.delete(socket.id);
        socketToRoom.delete(socket.id);
        console.log(`User ${username} disconnected`);
        sendGlobalUserList();
    });
}


/* * * * * * * * * * * * * * * * * * * *\
 *                                     *
 *          Helper Functions           *
 *                                     *
\* * * * * * * * * * * * * * * * * * * */

// Helper function: send room list to all clients
function sendRoomList() {
    const roomList = Object.keys(rooms).map(roomName => ({
        name: roomName,
        isPrivate: rooms[roomName].isPrivate,
        userCount: rooms[roomName].users.size,
        creator: rooms[roomName].creator
    }));
    
    io.sockets.emit("room_list", { rooms: roomList });
}

// Helper function: send list of all users to every client
function sendGlobalUserList() {
    const userArray = Array.from(globalUsers);
    io.sockets.emit("all_users_list", { users: userArray });
}

// Helper function: send user list to people in a given room
function sendUserList(roomName) {
    // check exists
    const room = rooms[roomName];
    if (!room) {
        return;
    }
    // need to convert from set because can't send a set directly
    const userArray = Array.from(room.users);
    const bannedArray = Array.from(room.bannedUsers);
    io.to(roomName).emit("users_in_room_list", { users: userArray, creator: String(room.creator),allowSharing: room.allowSharing || false, bannedUsers: bannedArray });
}