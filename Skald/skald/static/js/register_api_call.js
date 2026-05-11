const username = document.getElementById("username");
const email = document.getElementById("email");
const password = document.getElementById("password");
const signUpButton = document.getElementById("callapi");

signUpButton.addEventListener("click", async (event) => {
    event.preventDefault();

    const response = await fetch("/api/register", {
        method: "POST",
        headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            email: email.value,
            username: username.value,
            password: password.value
        })
    });
    const data = await response.json();
    if (response.ok) {
        //Registration successful send to login page
        window.location.href = "/login";
    } else {
        //Registration failed display error message
        alert(data.error);
    }
}
)

