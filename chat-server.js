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

io.sockets.on("connection", function (socket) {
    // This callback runs when a new Socket.IO connection is established.

    socket.on('message_to_server', function (data) {
        // This callback runs when the server receives a new message from the client.

        console.log("message: " + data["message"]); // log it to the Node.JS output
        io.sockets.emit("message_to_client", { message: data["message"] }) // broadcast the message to other users
    });
});
