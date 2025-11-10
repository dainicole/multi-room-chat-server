/* * * * * * * * * * * * * * * * * * * *\
 *                                     *
 *                                     *
 *                                     *
 *                                     *
 *       Using Socket Functions        *
 *                                     *
 *                                     *
 *                                     *
 *                                     *
\* * * * * * * * * * * * * * * * * * * */

const socketio = io.connect();

// global variables
let currentUsername = "";
let currentRoom = null;
let currentRoomUsers = null;
let currentRoomBannedUsers = null;
let allUsers = null;

// page initialization, especially for reconnecting
socketio.on("initialize_page", () => initializePage());

// change regardless of current room
socketio.on("room_list", (data) => receiveAvailableRoomList(data));
socketio.on("all_users_list", (data) => receiveAllUsersList(data));

// receive information from server
socketio.on("message_to_client", (data) => receiveMessageFromServer(data));
socketio.on("private_message_to_client", (data) => receivePrivateMessage(data));
socketio.on("users_in_room_list", (data) => receiveUsersInRoomList(data));
socketio.on("receive_invite", (data) => receiveRoomInvite(data));

socketio.on("room_created", (data) => roomCreatedConfirmation(data));
socketio.on("join_room_response", (data) => joinRoomResponse(data));


// alert messages
socketio.on("success_message", (data) => {
    alert(data.message);
});
socketio.on("error_message", (data) => {
    alert(data.message);
});
socketio.on("unban_message", (data) => {
    alert(data.message);
});

/* * * * * * * * * * * * * * * * * * * *\
 *                                     *
 *                                     *
 *                                     *
 *                                     *
 *     Socket Function Definitions     *
 *                                     *
 *                                     *
 *                                     *
 *                                     *
\* * * * * * * * * * * * * * * * * * * */



function receiveMessageFromServer(data) {
    //Append an HR thematic break and the escaped HTML of the new message
    document.getElementById("chatlog").appendChild(document.createElement("hr"));
    const messageText = `${data.username}: ${data.message}`;
    document.getElementById("chatlog").appendChild(document.createTextNode(messageText));
}

function receivePrivateMessage(data) {
    const { sender, recipient, message } = data;

    //Append an HR thematic break and the escaped HTML of the new message
    document.getElementById("private_chatlog").appendChild(document.createElement("hr"));
    const messageText = `${sender} to ${recipient} (Private): ${message}`;
    document.getElementById("private_chatlog").appendChild(document.createTextNode(messageText));
}

function receiveAvailableRoomList(data) {
    const roomsList = document.getElementById("available_rooms_list");
    // Clear existing list
    roomsList.innerHTML = "";
    
    data.rooms.forEach(room => {
        const li = document.createElement("li");
        li.textContent = room.name + (room.isPrivate ? " (Private)" : "");
        li.dataset.roomName = room.name;
        li.dataset.isPrivate = room.isPrivate;
        
        // Add click event to join room
        li.addEventListener("click", function() {
            joinRoom(room.name, room.isPrivate);
        });

        // delete room button (only available to room creator)
        if (currentUsername == room.creator) {
            const deleteButton = document.createElement("button");
            deleteButton.textContent = "Delete";
            deleteButton.className = "delete-btn";
            deleteButton.dataset.targetRoom = room.name;
            
            deleteButton.addEventListener("click", (event) => {
                // don't let "delete" click count as trying to join room
                event.stopPropagation(); 
                // delete the room
                socketio.emit("delete_room", {
                    roomName: room.name,
                    creator: room.creator
                });
            });

            // append button next to room name with space
            li.appendChild(document.createTextNode(" "));
            li.appendChild(deleteButton);
        }
    
        roomsList.appendChild(li);
    });
}

function receiveUsersInRoomList(data) {
    // receive information from server
    currentRoomUsers = (data && Array.isArray(data.users)) ? data.users : [];
    const roomCreator = data.creator;
    const allowSharing = data.allowSharing || false;
    currentRoomBannedUsers = data.bannedUsers || [];

    // display list of users and banned users in current room
    updateRoomUserListHtml(roomCreator);
    updateBannedUserListHtml(roomCreator);

    // update dropdown for private messaging users in room
    updateDropdown("pm_user_dropdown", currentRoomUsers, currentUsername);

    // Check permissions for inviting
    const isCreator = currentUsername === roomCreator;
    const canInvite = isCreator || allowSharing;
    
    // Show/hide invite container based on permissions
    const inviteContainer = document.getElementById("invite_container");
    if (canInvite && currentRoom) {
        inviteContainer.classList.remove("hidden");
        socketio.emit("get_all_users");
    } else {
        inviteContainer.classList.add("hidden");
    }
    
    // Toggle sharing button - show for creator only
    const toggleSharingBtn = document.getElementById("toggle_sharing_btn");
    if (isCreator) {
        toggleSharingBtn.classList.remove("hidden");
        toggleSharingBtn.textContent = allowSharing ? "Disable Sharing" : "Enable Sharing";
    } else {
        toggleSharingBtn.classList.add("hidden");
    }
    
    // Show current room info when in a room
    const currentRoomInfo = document.getElementById("current_room_info");
    if (currentRoom) {
        currentRoomInfo.classList.remove("hidden");
    } else {
        currentRoomInfo.classList.add("hidden");
    }
}

function receiveAllUsersList(data) {
    allUsers = data.users || [];
    setShareRoomHtml();
}

function roomCreatedConfirmation (data) {
    if (data.success) {
        alert(`Room "${data.roomName}" created successfully!`);
    } else {
        alert(`Error: ${data.message}`);
    }
}

function joinRoomResponse (data) {
    console.log("Join room response:", data);
    if (data.success) {
        currentRoom = data.roomName;
        document.getElementById("current_room_name").textContent = data.roomName;
        // Clear chat log when switching rooms
        document.getElementById("chatlog").innerHTML = "";
        // Show functionality that's only available in a room
        document.getElementById("current_room_info").classList.remove("hidden");
        document.getElementById("send_message_section").classList.remove("hidden");
        document.getElementById("public_messages").classList.remove("hidden");
        document.getElementById("private_messages").classList.remove("hidden");
    } else {
        alert(data.message);
        // Make html reflect if user was forced out of room
        if (data.failureReason && (data.failureReason == "kick" || data.failureReason == "ban"
            || (data.roomName && data.failureReason == "room_delete" && data.roomName == currentRoom))
           ) {
            hideRoomFunctionality();
        }
        // otherwise assume they want to stay in current room
    }
}

let pendingInviteRoomName = null;

function receiveRoomInvite(data) {
    console.log("Invite received:", data);
    const { roomName, inviterUsername, isPrivate } = data;
    const privateText = isPrivate ? " (Private)" : "";
    
    // Store room name
    pendingInviteRoomName = roomName;
    
    // Show invite notif
    document.getElementById("invite_message").textContent = 
        `${inviterUsername} invited you to join room "${roomName}"${privateText}. Accept?`;
    document.getElementById("invite_notification").classList.remove("hidden");
}

document.getElementById("accept_invite_btn").addEventListener("click", function() {
    console.log("Accepting invite");
    if (pendingInviteRoomName) {
        socketio.emit("accept_invite", { roomName: pendingInviteRoomName });
        document.getElementById("invite_notification").classList.add("hidden");
        pendingInviteRoomName = null;
    }
});

document.getElementById("decline_invite_btn").addEventListener("click", function() {
    console.log("Declining invite");
    document.getElementById("invite_notification").classList.add("hidden");
    pendingInviteRoomName = null;
});

/* * * * * * * * * * * * * * * * * * * *\
 *                                     *
 *      Socket Helper Functions        *
 *                                     *
\* * * * * * * * * * * * * * * * * * * */

function updateDropdown(dropdownHtmlId, dropdownContents, currentUsername) {
    // select correct dropdown
    const dropdown = document.getElementById(dropdownHtmlId);
    dropdown.innerHTML = "";

    // populate dropdown with given contents
    dropdownContents.forEach(user => {
        // don't let people select themselves in dropdown
        if (user != currentUsername) {
            const option = document.createElement('option');
            option.value = user;
            option.textContent = user;
            dropdown.appendChild(option);
        };
    });

    // If no users in dropdown add a message
    if (dropdown.options.length === 0) {
        const option = document.createElement('option');
        option.textContent = "No available users";
        option.disabled = true;
        dropdown.appendChild(option);
    }
}

function setShareRoomHtml() {
    // only update html if you're inside a room
    if(currentRoom) {
        // allUsers - currentRoomUsers
        const usersOutsideRoom = allUsers.filter(user => !currentRoomUsers.includes(user));
        
        // Populate dropdown with users NOT in current room
        updateDropdown("invite_user_dropdown", usersOutsideRoom, currentUsername)
    }
}

function updateRoomUserListHtml(roomCreator) {
    // only update html if you're inside a room
    if(currentRoom) {
        const userList = document.getElementById("current_room_users");
        userList.innerHTML = "";

        currentRoomUsers.forEach(user => {
            const li = document.createElement("li");
            li.textContent = String(user);

            // only let room creator kick/ban users
            if (currentUsername == roomCreator && currentUsername != user) {
                // kick button
                const kickButton = document.createElement("button");
                kickButton.textContent = "Kick";
                kickButton.className = "kick-btn";
                kickButton.dataset.targetUser = user;
                
                kickButton.addEventListener("click", () => {
                    socketio.emit("kick_user", { 
                        targetUsername: user, 
                        roomName: currentRoom
                    });
                });

                // ban button
                const banButton = document.createElement("button");
                banButton.textContent = "Ban";
                banButton.className = "ban-btn";
                banButton.dataset.targetUser = user;
                
                banButton.addEventListener("click", () => {
                    socketio.emit("ban_user", { 
                        targetUsername: user, 
                        roomName: currentRoom
                    });
                });

                // append buttons next to username with spaces
                li.appendChild(document.createTextNode(" "));
                li.appendChild(kickButton);
                li.appendChild(document.createTextNode(" "));
                li.appendChild(banButton);
            }
            
            userList.appendChild(li);
        });
    }
}

function updateBannedUserListHtml(roomCreator) {
    // only update html if you're inside a room
    if(currentRoom) {
        const bannedList = document.getElementById("banned_users");
        bannedList.innerHTML = "";

        currentRoomBannedUsers.forEach(user => {
            const li = document.createElement("li");
            li.textContent = String(user);

            // only let room creator unban users
            if (currentUsername == roomCreator && currentUsername != user) {
                // unban button
                const unbanButton = document.createElement("button");
                unbanButton.textContent = "Unban";
                unbanButton.className = "unban-btn";
                unbanButton.dataset.targetUser = user;
                
                unbanButton.addEventListener("click", () => {
                    socketio.emit("unban_user", { 
                        targetUsername: user, 
                        roomName: currentRoom
                    });
                });

                // append button next to username with spaces
                li.appendChild(document.createTextNode(" "));
                li.appendChild(unbanButton);
            }
            bannedList.appendChild(li);
        });
    }
}
/* * * * * * * * * * * * * * * * * * * *\
 *                                     *
 *          Message Functions          *
 *                                     *
\* * * * * * * * * * * * * * * * * * * */

// Send message function
function sendMessage(event) {
    event.preventDefault();

    if (!currentRoom) {
        alert("You must join a room before sending messages!");
        return;
    }

    const msg = document.getElementById("message_input").value;
    if (msg.trim() !== "") {
        socketio.emit("message_to_server", {
            message: msg,
            username: currentUsername
        });
        document.getElementById("message_input").value = ""; // Clear input
    }
}
document.getElementById("send_msg_btn").addEventListener("click", sendMessage, false);


// Send private message function
function sendPrivateMessage(event) {
    event.preventDefault();

    if (!currentRoom) {
        alert("You must join a room before sending messages!");
        return;
    }

    const msg = document.getElementById("private_msg_input").value;
    const recipient = document.getElementById("pm_user_dropdown").value;
    if (msg.trim() !== "") {
        socketio.emit("send_private_msg", { 
            recipientUsername: recipient, 
            message: msg
        });
        document.getElementById("private_msg_input").value = ""; // Clear message input
    }
}
document.getElementById("send_pm_btn").addEventListener("click", sendPrivateMessage, false);


/* * * * * * * * * * * * * * * * * * * *\
 *                                     *
 *      Room Management Functions      *
 *                                     *
\* * * * * * * * * * * * * * * * * * * */

// Join room function
function joinRoom(roomName, isPrivate) {
    if (!currentUsername) {
        alert("Please set your username first!");
        return;
    }
    
    let password = null;
    if (isPrivate) {
        password = prompt(`Enter password for room "${roomName}":`);
        if (password === null) {
            return;
        }
    }
    
    socketio.emit("join_room", {
        roomName: roomName,
        password: password
    });
}

// Create room function
function createRoom(event) {
    event.preventDefault();
    
    const roomName = document.getElementById("room_name").value.trim();
    const isPrivate = document.getElementById("private_room_checkbox").checked;
    const password = document.getElementById("room_password").value;
    const allowSharing = document.getElementById("allow_sharing_checkbox") ? document.getElementById("allow_sharing_checkbox").checked : false;

    
    if (roomName === "") {
        alert("Please enter a room name");
        return;
    }
    
    if (isPrivate && password === "") {
        alert("Please enter a password for the private room");
        return;
    }
    
    // Create room event to server
    socketio.emit("create_room", {
        roomName: roomName,
        isPrivate: isPrivate,
        password: isPrivate ? password : null,
        creator: currentUsername,
        allowSharing: allowSharing
    });
    
    // Clear form
    document.getElementById("room_name").value = "";
    document.getElementById("room_password").value = "";
    document.getElementById("private_room_checkbox").checked = false;
    document.getElementById("room_password").disabled = true;
}
document.getElementById("create_room_form").addEventListener("submit", createRoom, false);

// Enable/disable password field based on private checkbox
document.getElementById("private_room_checkbox").addEventListener("change", function() {
    document.getElementById("room_password").disabled = !this.checked;
});

// Toggle sharing permissions
document.getElementById("toggle_sharing_btn").addEventListener("click", function() {
    if (!currentRoom) {
        alert("You must be in a room!");
        return;
    }
    
    socketio.emit("share_room_permissions", {
        roomName: currentRoom
    });
});

// Send invite function
function sendInvite(event) {
    event.preventDefault();
    
    if (!currentRoom) {
        alert("You must be in a room to invite users!");
        return;
    }
    
    const targetUsername = document.getElementById("invite_user_dropdown").value;
    if (!targetUsername) {
        alert("Please select a user to invite");
        return;
    }
    
    socketio.emit("send_invite", {
        targetUsername: targetUsername,
        roomName: currentRoom
    });
}
document.getElementById("invite_form").addEventListener("submit", sendInvite, false);

function hideRoomFunctionality() {
    // clear old room information
    currentRoom = null;
    document.getElementById("current_room_name").textContent = "Not in a room";
    document.getElementById("invite_user_dropdown").innerHTML = "";
 
    document.getElementById("current_room_users").innerHTML = "";
    document.getElementById("banned_users").innerHTML = "";
    document.getElementById("chatlog").innerHTML = "";
    document.getElementById("pm_user_dropdown").innerHTML = "";
    document.getElementById("invite_user_dropdown").innerHTML = "";

    // hide from browser
    document.getElementById("current_room_info").classList.add("hidden");
    document.getElementById("send_message_section").classList.add("hidden");
    document.getElementById("public_messages").classList.add("hidden");
    document.getElementById("private_messages").classList.add("hidden");
    document.getElementById("invite_container").classList.add("hidden");
}
/* * * * * * * * * * * * * * * * * * * *\
 *                                     *
 *                                     *
 *           Login Functions           *
 *                                     *
 *                                     *
\* * * * * * * * * * * * * * * * * * * */

// in case a user disconnects, show them the login page again
function initializePage() {
    // show "set display name" section
    document.getElementById("login_section").classList.remove("hidden");
    document.getElementById("greet_user_section").classList.add("hidden");

    // hide site functionality until you've set a name
    document.getElementById("room_section").classList.add("hidden");
    document.getElementById("invite_notification").classList.add("hidden");
    hideRoomFunctionality();
}

// Logs in user, changes "enter display name" section into a greeting message
async function setDisplayName(event) {
    // stop page from refreshing
    event.preventDefault();
    
    // get username they typed in
    const username = document.getElementById("username").value.trim();
    
    if (username === "") {
        alert("Please enter a username");
        return;
    }

    // enforce unique username (need to wait for server response)
    const usernameTaken = await new Promise((resolve) => {
        socketio.emit("check_username_unique", { username: username });

        socketio.on("unique_username_response", (data) => {
            resolve(data.usernameTaken);
        });
    });

    if (usernameTaken) {
        alert("This username is already taken");
        return;
    }

    currentUsername = username;
    document.getElementById("greet_user_message").textContent = `Hi, ${username}`;
    
    // hide the "enter a display name" section, show the greeting section instead
    document.getElementById("login_section").classList.add("hidden");
    document.getElementById("greet_user_section").classList.remove("hidden");

    // show the site functionality once you've set a name
    document.getElementById("room_section").classList.remove("hidden");
    document.getElementById("current_room_info").classList.remove("hidden");
    
    // Notify server of username
    socketio.emit("set_username", { username: username });
}

document.getElementById("login_btn").addEventListener("click", setDisplayName, false);