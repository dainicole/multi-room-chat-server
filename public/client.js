/* * * * * * * * * * * * * * * * * * * *\
 *                                     *
 *                                     *
 *                                     *
 *                                     *
 *          Socket Functions           *
 *                                     *
 *                                     *
 *                                     *
 *                                     *
\* * * * * * * * * * * * * * * * * * * */

const socketio = io.connect();
socketio.on("message_to_client",function(data) {
    //Append an HR thematic break and the escaped HTML of the new message
    document.getElementById("chatlog").appendChild(document.createElement("hr"));
    document.getElementById("chatlog").appendChild(document.createTextNode(data['message']));
});

function sendMessage(event){
    // stop page from refreshing
    event.preventDefault();

    const msg = document.getElementById("message_input").value;
    socketio.emit("message_to_server", {message:msg});
}
document.getElementById("send_msg_btn").addEventListener("click", sendMessage, false);
 






/* * * * * * * * * * * * * * * * * * * *\
 *                                     *
 *                                     *
 *                                     *
 *                                     *
 *           Other Functions           *
 *                                     *
 *                                     *
 *                                     *
 *                                     *
\* * * * * * * * * * * * * * * * * * * */

// initialization: hide the welcome message until they give a username
document.getElementById("greet_user_section").style.display = "none";

// Changes "enter display name" section into a greeting message
function setDisplayName(event) {
    // stop page from refreshing
    event.preventDefault();

    // set greeting
    const username = document.getElementById("username").value;
    document.getElementById("greet_user_message").textContent = `Hi, ${username}`;

    // hide the "enter a display name" section, show the greeting section instead
    document.getElementById("login_section").style.display = "none";
    document.getElementById("greet_user_section").style.display = "block";
}
document.getElementById("login_btn").addEventListener("click", setDisplayName, false);
 