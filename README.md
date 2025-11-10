[![Review Assignment Due Date](https://classroom.github.com/assets/deadline-readme-button-22041afd0340ce965d47ae6ef1cefeee28c7c493a6346c4f15d667ab976d596c.svg)](https://classroom.github.com/a/hu2d5PMB)
# CSE3300
Nicole Dai 522011 dainicole <br>
Ayla Burba 517938 a-burba <br>

Link (on local host): http://localhost:3456/ <br>
Link (on EC2 instance): http://ec2-3-21-169-253.us-east-2.compute.amazonaws.com:3456/
NOTE ABOUT LINK: only go to 3456 in browser, don't try to add /chat-server.js or anything to the end (it won't work)

Creative Portion:
The first main feature we added was being able to invite users to a room. Once a room as been created, the owner/creator of the room is able to invite any user (not currently in the room). They also have the ability to enable sharing permissions to any other users, so now everyone in the room can invite a new user. Banned users cannot be invited into the room. However, new users can be invited into the room regardless of whether or not the room is private (bypasses password). 

Additionally, we added multiple other features to make this more like a proper chat site. Firstly, we enforce unique usernames and unique room names so that everything can be uniquely identified and one user can't impersonate another. Another noticeable change is that we handle reconnecting to the server gracefully. Only doing the assignment according to the specified rubric means that if you restart your server, every client will still think that they're connected because the page will still show their username, the old rooms, and any other information that was visible before restarting the server. This also applies if the client has issues on their own end and disconnects from the server themself. With the re-initialization, the user knows what happened and won't be confused by an unresponsive page like if we hadn't implemented this feature. Finally, we also made it possible to "undo" actions, so aside from just creating rooms and banning users, room creators can also delete rooms and unban users.





<br><br><br><br><br><br><br><br><br>
Rubric

| Possible | Requirement                                                                     | 
|----------|---------------------------------------------------------------------------------|
| 5        | Users can create chat rooms with an arbitrary room name                         |             
| 5        | Users can join an arbitrary room                                                |             
| 5        | Chatroom displays a list of users in the room                                   |             
| 5        | Private, password protected rooms can be created                                |             
| 3        | Creators of room can temporarily kick users from the room                       |             
| 2        | Creators of room can permanently ban users from the room                        |             
| 1        | A user's message shows their username and is sent to everyone in the room       |             
| 4        | Users can send private messages to other users in the room                      |             
| 2        | Code is well-formated and easy to read                                          |             
| 2        | Site passes the [HTML5 validator](https://validator.w3.org/)                    |             
| 0.5      | `package.json` is included, with all dependencies needed to run the application |             
| 0.5      | `node_modules` is ignored by git using a `.gitignore` file                      |             
| 4        | Communicating with others and joining rooms is easy and intuitive               |             
| 1        | Site is visually appealing                                                      |             

## Creative Portion (10 possible)
