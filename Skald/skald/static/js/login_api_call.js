const usernameOrEmailInput = document.getElementById("userid");
const passwordInput = document.getElementById("password");
const loginButton = document.getElementById("callapi");

loginButton.addEventListener("click", async (event) => {
    event.preventDefault();

    const response = await fetch("/api/login", {
        method: "POST",
        headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            emailOrUsername: usernameOrEmailInput.value,
            password: passwordInput.value
        })
    });
    const data = await response.json();
    if (response.ok) {
        //Login succesful send to campaign page
        window.location.href = "/library";
    } else {
        //Login failed display error message
        alert(data.error);
    }
});
