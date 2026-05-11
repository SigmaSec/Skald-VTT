const container = document.getElementById("campaigns-container");
const campaignInvitedToSelector = document.getElementById("campaigns-invited-to-selector");
const playInvitedCampaignButton = document.getElementById("play-invited-campaign-button");
const logOutButton = document.getElementById("log-out-button");
const modal = document.getElementById("create-modal");
const createCampaignInput = document.getElementById("modal-campaign-name");
const confirmButton = document.getElementById("create-confirm");
const cancelButton = document.getElementById("create-cancel");

//Fetches users campaigns
async function loadCampaigns() {
	const response = await fetch("/api/get_campaigns", {
		method: "GET",
		headers: {
			'accept': 'application/json',
		}
	});
	
	const content = await response.json();	
	return content;
}
//Fetches campaigns user is invited to 
async function loadCampaignsInvitedTo() {
	const response = await fetch("/api/get_campaigns_invited_to", {
		method: "GET",
		headers: {
			'accept': 'application/json',
		}
	});

	const content = await response.json();
	return content;
}
//Renders campaign cards
function renderCampaigns(campaigns) {
	container.innerHTML = ""; // clear existing

//Creates a card for each campaign
	campaigns.forEach(campaign => {
		const card = document.createElement("div");
		card.classList.add("campaign-card");
		card.textContent = campaign.title;

		const editButton = document.createElement("span");
		editButton.classList.add("card-action");
		editButton.textContent = "Edit";

		editButton.addEventListener("click", async (e) => {
			e.stopPropagation();

			const newName = prompt("Enter new campaign name:", campaign.title);
			if (!newName || newName.trim() === "") return;

			try {
				const res = await fetch("/api/retitle_campaign", {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"Accept": "application/json"
					},
					body: JSON.stringify({
						campaign_id: campaign.campaign_id,
						new_title: newName.trim()
					})
				});

				const data = await res.json();

				if (!res.ok) {
					alert(data.error || "Edit failed");
					return;
				}

				loadCampaigns().then(data => renderCampaigns(data.campaigns));

			} catch (err) {
				console.error(err);
				alert("Network error")
			}
		});

		card.addEventListener("click", () => {
			window.location = "/campaign/" + campaign.campaign_id;
		});

		card.appendChild(editButton);
		container.appendChild(card);
	});

//Creates a "Create New Campaign" card
	const createCard = document.createElement("div");
	createCard.classList.add("campaign-card");
	createCard.classList.add("create-card");
	createCard.textContent = "+ Create New Campaign";

	createCard.addEventListener("click", () => {
		modal.classList.remove("hidden");
		createCampaignInput.value = "";
		createCampaignInput.focus();
	});

	container.appendChild(createCard);
}

//Loads and displays users campaigns to the page
loadCampaigns().then(data => {
	renderCampaigns(data.campaigns);
}).catch(err => {
	console.error("Failed to load campaigns:", err);
});

//Loads and displays users invited campaigns (still a dropdown)
loadCampaignsInvitedTo().then(campaigns => {
	for (const campaign of campaigns.campaigns) {
		createCampaignInvitedToOption(campaign.title, campaign.campaign_id);
	}
});

//Handles the confirm button
confirmButton.addEventListener("click", async () => {
	const name = createCampaignInput.value.trim();

	if (!name) {
		alert("Please enter a campaign name");
		return;
	}

	try {
		const res = await fetch("/api/create_campaign", {
			method: "POST",
			headers: {
				"accept": "application/json",
				"content-type": "application/json",
			},
			body: JSON.stringify({ campaign_name: name })
		});

		const data = await res.json();

		//Handles errors with creating campaigns
		if (!res.ok || data.error) {
			alert(data.error || "Error creating campaign");
			return;
		}

		//Reloads displayed campaigns
		await loadCampaigns().then(data => {
			renderCampaigns(data.campaigns);
		});
		
		//Hides the pop up after creating a campaign name
		modal.classList.add("hidden");

	} catch (err) {
		console.error(err);
		alert("Network error creating campaign");
	}
});

//Handles the cancel button
cancelButton.addEventListener("click", () => {
	modal.classList.add("hidden");
});

function createCampaignOption(campaignName, campaignId) {
	const option = document.createElement("option");
	option.value = campaignId;
	option.textContent = campaignName;
}

function createCampaignInvitedToOption(campaignName, campaignId) {
	const option = document.createElement("option");
	option.value = campaignId;
	option.textContent = campaignName;
	campaignInvitedToSelector.appendChild(option);
}

playInvitedCampaignButton.addEventListener("click", () => {
	const selectedCampaignId = campaignInvitedToSelector.value;
	if (selectedCampaignId) {
		window.location = "/campaign/" + selectedCampaignId;
	}
});

logOutButton.addEventListener("click", async (event) => {
	event.preventDefault

	const response = await fetch("api/logout", {
		method: "Post",
		headers: {
			'Accept': "application/json",
			'Content-Type': 'application/json'
		},
	})
	const data = await response.json();
	if (response.ok){
		//Logout succesful send to landing page
		window.location.href = "/"
	}
	else {
		//Logout failed display error message
		alert(data.error)
	}
})