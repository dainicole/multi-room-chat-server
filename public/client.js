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
function setDisplayName() {
    // set greeting
    const username = document.getElementById("username").value;
    document.getElementById("greet_user_message").textContent = `Hi, ${username}`;

    // hide the "enter a display name" section, show the greeting section instead
    document.getElementById("login_section").style.display = "none";
    document.getElementById("greet_user_section").style.display = "block";
}
document.getElementById("login_btn").addEventListener("click", setDisplayName, false);
 