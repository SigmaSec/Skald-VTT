const workspace = document.getElementById("workspace");
const boardContainer = document.getElementById("board-container");
const board = document.getElementById("board");
const tokenBox = document.getElementById("token-box");
const draggingToken = document.getElementById("dragging-token")
const campaignTitleInput = document.getElementById("campaign-title");
const inviteInput = document.getElementById("invite-input");
const inviteButton = document.getElementById("invite");
const tokenUpload = document.getElementById("token-upload");
const lastRollDisplay = document.getElementById("last-roll");
const diceSelector = document.getElementById("dice-to-roll");
const numOfRolls = document.getElementById("NumRolls");
const rollDiceButton = document.getElementById("RollDice");
const returnToLibraryButton = document.getElementById("return-to-library");

const IMAGE_PATH = "/uploads/"
let isMouse0Down = false;
let isMouse3Down = false
let boardStartX, boardStartY;
let boardOffsetX = 0, boardOffsetY = 0;
let draggingTokenStartX, draggingTokenStartY;
let boardScale = parseFloat(getComputedStyle(board).scale) || 0.75;

function parseActiveTokenId(value) {
	const parsed = Number(value);
	return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

// Object of the data of each token in the TokenBox
class TokenBoxTokenData {
	constructor(imageSource) {
		this.img = IMAGE_PATH + imageSource;
	}

	setImageSource(imageSource) {
		this.img = IMAGE_PATH + imageSource;
	}
}

// Object of the data of each token on the board
class TokenData {
	constructor(imageSource, position_x, position_y, token_id = null, active_token_id = null) {
		const staticIndex = imageSource.indexOf(IMAGE_PATH);

		if (staticIndex !== -1) {
			this.img = imageSource;
		} else {
			this.img = IMAGE_PATH + imageSource;
		}

		this.position_x = position_x;
		this.position_y = position_y;
		this.token_id = token_id;
		this.active_token_id = active_token_id
	}
}

// Object holding the data of the board, which contains the position and each token.
class BoardData {
	constructor() {
		this.timeStamp = Date.now();
		this.resolution = { x: 1000, y: 1000 };
		this.tokens = [];
	}

	addToken(token) {
		this.tokens.push(token);
	}

	toJSON() {
		return {
			timeStamp: this.timeStamp,
			resolution: this.resolution,
			tokens: this.tokens
		};
	}

	static fromJSON(data) {
		const boardData = new BoardData();
		boardData.timeStamp = data.timeStamp;
		boardData.resolution = data.resolution;
		boardData.tokens = data.tokens.map(t => new TokenData(t.image_url, t.position_x, t.position_y, t.token_id));
		return boardData;
	}
}

// Global board data of the workspace
let boardData = new BoardData();
const pendingDeleteActiveTokenIds = new Set();

function parseLastDiceRollResult(rawLastDiceRollResult) {
	if (rawLastDiceRollResult == null || rawLastDiceRollResult === "") {
		return null;
	}

	if (typeof rawLastDiceRollResult === "object") {
		return rawLastDiceRollResult;
	}

	if (typeof rawLastDiceRollResult === "string") {
		try {
			return JSON.parse(rawLastDiceRollResult);
		} catch {
			return rawLastDiceRollResult;
		}
	}

	return String(rawLastDiceRollResult);
}

function formatLastDiceRoll(rawLastDiceRollResult) {
	const parsedLastDiceRoll = parseLastDiceRollResult(rawLastDiceRollResult);

	if (parsedLastDiceRoll === null) {
		return "Last Roll: -";
	}

	if (typeof parsedLastDiceRoll !== "object") {
		return "Last Roll: " + parsedLastDiceRoll;
	}

	const rolls = Array.isArray(parsedLastDiceRoll.rolls) ? parsedLastDiceRoll.rolls.join(", ") : "-";
	const total = parsedLastDiceRoll.total ?? "-";
	const advantage = parsedLastDiceRoll.advantage ?? "-";
	const disadvantage = parsedLastDiceRoll.disadvantage ?? "-";

	return [
		"Previous Roll:",
		"Total: " + total,
		"Rolls: [" + rolls + "]",
		"Advantage: " + advantage,
		"Disadvantage: " + disadvantage
	].join("\n");
}

function syncCampaignData(campaignData) {
	if (!campaignData) {
		return;
	}

	const serverTitle = typeof campaignData.title === "string" ? campaignData.title : "";
	if (serverTitle && document.activeElement !== campaignTitleInput) {
		campaignTitleInput.value = serverTitle;
	}

	lastRollDisplay.textContent = formatLastDiceRoll(campaignData.last_dice_roll_result);

	const mapImageUrl = typeof campaignData.image_url === "string" ? campaignData.image_url.trim() : "";
	if (mapImageUrl) {
		board.style.backgroundImage = "url(\"" + IMAGE_PATH + mapImageUrl + "\")";
		board.style.backgroundSize = "cover";
		board.style.backgroundPosition = "center";
		board.style.backgroundRepeat = "no-repeat";
	} else {
		board.style.backgroundImage = "none";
		board.style.removeProperty("background-size");
		board.style.removeProperty("background-position");
		board.style.removeProperty("background-repeat");
	}
	window.CAMPAIGN_DATA = { ...window.CAMPAIGN_DATA, ...campaignData };
}

// Removes or Adds token from the board data
async function editActiveToken(campaign_id, token_id, isAdding, position_x, position_y, token_index, active_token_id, boardTokenElement = null) {
	const requestedDeleteActiveTokenId = isAdding ? null : parseActiveTokenId(active_token_id);

	return fetch("/api/edit_active_token", {
		method: "POST",
		headers: {
			"accept": "application/json",
			"content-type": "application/json",
		},
		body: JSON.stringify({
			campaign_id: campaign_id,
			token_id: token_id,
			isAdding: isAdding,
			position_x: position_x,
			position_y: position_y,
			active_token_id: active_token_id
		})
	}).then(response => {
		if (!response.ok) {
			throw new Error("Failed to edit active token");
		}
		return response.json();
	})
	.then(data => {
		if (isAdding) {
			if (token_index != null && boardData.tokens[token_index]) {
				boardData.tokens[token_index].active_token_id = data.active_token_id;
			}

			const targetToken = boardTokenElement || board.querySelectorAll('.board-token')[token_index];
			if (targetToken) {
				targetToken.dataset.activeTokenId = data.active_token_id;
				if (targetToken.dataset.pendingDelete === "true") {
					targetToken.dataset.pendingDelete = "false";
					const resolvedActiveTokenId = parseActiveTokenId(data.active_token_id);
					if (resolvedActiveTokenId !== null) {
						pendingDeleteActiveTokenIds.add(resolvedActiveTokenId);
					}
					editActiveToken(campaign_id, token_id, false, null, null, null, data.active_token_id);
				}
			}
		} else if (requestedDeleteActiveTokenId !== null) {
			pendingDeleteActiveTokenIds.delete(requestedDeleteActiveTokenId);
		}
	}).catch(error => {
		if (requestedDeleteActiveTokenId !== null) {
			pendingDeleteActiveTokenIds.delete(requestedDeleteActiveTokenId);
		}
		console.error("Failed to edit active token:", error);
	});
}

// Sets the index of the board token element for the purpose of identifying tokens
function setBoardTokenIndex(boardToken, index) {
	boardToken.dataset.index = index;
}

// Indexes through each board token and updates their indices
function updateBoardTokenIndices() {
	board.querySelectorAll('.board-token').forEach((tokenElement, index) => {
		setBoardTokenIndex(tokenElement, index);
	});
}

// Creates a board token element with the common DOM structure and dataset fields.
function createBoardTokenElement(tokenData, index, pendingDelete = false) {
	const boardToken = document.createElement("div");
	boardToken.classList.add("board-token");

	const img = document.createElement("img");
	img.src = tokenData.img;
	boardToken.appendChild(img);

	boardToken.style.left = tokenData.position_x + "px";
	boardToken.style.top = tokenData.position_y + "px";
	boardToken.dataset.tokenId = tokenData.token_id;
	boardToken.dataset.activeTokenId = tokenData.active_token_id;
	boardToken.dataset.pendingDelete = pendingDelete ? "true" : "false";
	setBoardTokenIndex(boardToken, index);

	return boardToken;
}

function registerBoardTokenRemoval(boardToken, tokenId, includePendingDelete = false) {
	boardToken.addEventListener("mousedown", mouseDownEvent => {
		if (mouseDownEvent.button == 0) {
			enableDraggingToken(boardToken, mouseDownEvent.clientX, mouseDownEvent.clientY);
			if (board.contains(boardToken)) {
				board.removeChild(boardToken);
			}

			const tokenIndex = Number(boardToken.dataset.index);
			const activeTokenId = parseActiveTokenId(boardToken.dataset.activeTokenId);
			if (!Number.isNaN(tokenIndex)) {
				boardData.tokens.splice(tokenIndex, 1);
				updateBoardTokenIndices();
				if (activeTokenId !== null) {
					pendingDeleteActiveTokenIds.add(activeTokenId);
					editActiveToken(window.CAMPAIGN_DATA.campaign_id, tokenId, false, null, null, null, activeTokenId);
				} else if (includePendingDelete) {
					boardToken.dataset.pendingDelete = "true";
				}
			}
		}
	});
}

// Loads the board
function loadBoardData(activeTokenData) {
	let index = 0;
	for (const tokenData of activeTokenData) {
		const boardTokenData = new TokenData(tokenData.image_url, tokenData.position_x, tokenData.position_y, tokenData.token_id, tokenData.active_token_id);
		boardData.addToken(boardTokenData);

		const boardToken = createBoardTokenElement(boardTokenData, index);
		registerBoardTokenRemoval(boardToken, tokenData.token_id);
		board.appendChild(boardToken);

		index += 1;
	}
}

// Loads the tokens in the TokenBox from an array
function loadTokensData(tokenDataArray) {
	tokenDataArray.forEach(token => {
		addTokenBoxToken(token);
	});
}

function addTokenBoxToken(token) {
	const tokenBoxToken = document.createElement("div");
	tokenBoxToken.classList.add("token");

	const img = document.createElement("img");
	img.src = IMAGE_PATH + token.image_url;
	tokenBoxToken.appendChild(img);
	tokenBoxToken.dataset.tokenId = token.token_id;

	tokenBox.appendChild(tokenBoxToken);
}

function syncTokenBoxData(savedTokens) {
	const serverTokenIds = new Set(savedTokens.map(token => String(token.token_id)));

	for (const tokenElement of Array.from(tokenBox.querySelectorAll(".token"))) {
		if (!serverTokenIds.has(tokenElement.dataset.tokenId)) {
			tokenElement.remove();
		}
	}

	const localTokenIds = new Set(
		Array.from(tokenBox.querySelectorAll(".token")).map(tokenElement => tokenElement.dataset.tokenId)
	);

	for (const token of savedTokens) {
		const tokenId = String(token.token_id);
		if (!localTokenIds.has(tokenId)) {
			addTokenBoxToken(token);
			localTokenIds.add(tokenId);
		}
	}
}

// Continuously poll for the current state of the campaign
async function pollCampaignState() {
	while (true) {
		const response = await fetch("/api/get_campaign_data?campaign_id=" + window.CAMPAIGN_DATA.campaign_id);
		if (!response.ok) {
			console.error(response.statusText);
			await new Promise(resolve => setTimeout(resolve, 5000));
			continue;
		}

		const data = await response.json();
		const campaignData = data.campaign_data;
		const tokenData = Array.isArray(data.token_data) ? data.token_data : [];
		const savedTokens = Array.isArray(data.saved_tokens) ? data.saved_tokens : [];

		const serverActiveTokenIds = new Set(
			tokenData
				.map(token => parseActiveTokenId(token.active_token_id))
				.filter(activeTokenId => activeTokenId !== null)
		);

		for (let index = boardData.tokens.length - 1; index >= 0; index -= 1) {
			const localToken = boardData.tokens[index];
			const localActiveTokenId = parseActiveTokenId(localToken.active_token_id);

			if (localActiveTokenId !== null && !serverActiveTokenIds.has(localActiveTokenId)) {
				boardData.tokens.splice(index, 1);
				const tokenElement = board.querySelector(`.board-token[data-active-token-id="${localActiveTokenId}"]`);
				if (tokenElement) {
					board.removeChild(tokenElement);
				}
			}
		}

		const localActiveTokenIds = new Set(
			boardData.tokens
				.map(token => parseActiveTokenId(token.active_token_id))
				.filter(activeTokenId => activeTokenId !== null)
		);

		for (const token of tokenData) {
			const activeTokenId = parseActiveTokenId(token.active_token_id);
			if (activeTokenId === null || localActiveTokenIds.has(activeTokenId) || pendingDeleteActiveTokenIds.has(activeTokenId)) {
				continue;
			}

			const syncedTokenData = new TokenData(token.image_url, token.position_x, token.position_y, token.token_id, activeTokenId);
			boardData.addToken(syncedTokenData);
			const boardToken = createBoardTokenElement(syncedTokenData, boardData.tokens.length - 1);
			registerBoardTokenRemoval(boardToken, syncedTokenData.token_id);
			board.appendChild(boardToken);
			localActiveTokenIds.add(activeTokenId);
		}

		syncTokenBoxData(savedTokens);
		syncCampaignData(campaignData);
		updateBoardTokenIndices();

		await new Promise(resolve => setTimeout(resolve, 500));
	}
}

// Helper function because js doesn't have Math.clamp()
function clamp(value, min, max) {
	return Math.min(Math.max(value, min), max);
}

// Makes the dragginToken element appear and follow the cursor based on another token element.
function enableDraggingToken(originalToken, mouseX, mouseY) {
	if (originalToken) {
		const originalTokenRect = originalToken.getBoundingClientRect();
		const isBoardToken = board.contains(originalToken);

		draggingToken.querySelector("img").src = originalToken.querySelector("img").src
		draggingToken.dataset.tokenId = originalToken.dataset.tokenId || null;

		if (isBoardToken) {
			draggingToken.style.width = originalTokenRect.width / boardScale + "px";
			draggingToken.style.height = originalTokenRect.height / boardScale + "px";
			draggingToken.style.scale = board.style.scale;
		} else {
			draggingToken.style.width = originalTokenRect.width + "px";
			draggingToken.style.height = originalTokenRect.height + "px";
			draggingToken.style.scale = 1;
		}

		draggingToken.style.left = mouseX + "px"
		draggingToken.style.top = mouseY + "px"
		draggingToken.dataset.origin = isBoardToken ? "board" : "box";

		draggingToken.style.display = "block"

		document.addEventListener("mousemove", dragToken);
	}
}

// Updates the position and scale of the board based on the current offset and scale values
function updateBoardTransform() {
	boardOffsetX = clamp(boardOffsetX, -boardScale * 1000 / 2, boardScale * 1000 / 2);
	boardOffsetY = clamp(boardOffsetY, -boardScale * 1000 / 2, boardScale * 1000 / 2);

	board.style.translate = boardOffsetX + "px " + boardOffsetY + "px";
	board.style.scale = boardScale;
}

// Drags the board based on mouse movement
function dragBoard(mouseMoveEvent) {
	if (isMouse3Down) {
		boardOffsetX = mouseMoveEvent.clientX - boardStartX,
			boardOffsetY = mouseMoveEvent.clientY - boardStartY
		updateBoardTransform();
	}
}

// Drags the draggingToken based on mouse movement
function dragToken(mouseMoveEvent) {
	if (isMouse0Down) {
		draggingToken.style.left = mouseMoveEvent.clientX + "px";
		draggingToken.style.top = mouseMoveEvent.clientY + "px";
	}
}

returnToLibraryButton.addEventListener("click", () => {
	window.location.href = "/library";
});

// Listens for wheel events to zoom the board in and out
boardContainer.addEventListener("wheel", wheelEvent => {
	boardScale = clamp(boardScale - wheelEvent.deltaY / 1000, 0.25, 4);
	updateBoardTransform();
});

// Listens for middle mouse clicks to drag the board around
board.addEventListener("mousedown", mouseDownEvent => {
	if (mouseDownEvent.button == 1) {
		boardStartX = mouseDownEvent.clientX - boardOffsetX;
		boardStartY = mouseDownEvent.clientY - boardOffsetY;

		document.addEventListener("mousemove", dragBoard);

		updateBoardTransform();
	}
});

// Listens for the mouse entering the board to modify the draggintgToken scale
board.addEventListener("mouseenter", () => {
	draggingToken.style.scale = board.style.scale
});

// Listens for the mouse leaving the board to reset thedraggingToken scale
board.addEventListener("mouseleave", () => {
	draggingToken.style.scale = 1;
});

inviteButton.addEventListener("click", () => {
	const usernameToInvite = inviteInput.value.trim();
	if (usernameToInvite === "") {
		return;
	}

	fetch("/api/invite_to_campaign", {
		method: "POST",
		headers: {
			"accept": "application/json",
			"content-type": "application/json",
		},	
		body: JSON.stringify({
			campaign_id: window.CAMPAIGN_DATA.campaign_id,
			username_to_invite: usernameToInvite,
		})
	}).then(response => response.json())
	.then(data => {
		if (data.error) {
			console.log("Error inviting user: " + data.error);
			inviteButton.textContent = "Invite Failed";
			setTimeout(() => {
				inviteButton.textContent = "Invite";
			}, 1337);
		} else {
			console.log("User invited successfully!");
			inviteButton.textContent = "Invite Sent";
			setTimeout(() => {
				inviteButton.textContent = "Invite";
			}, 1337);
		}
		inviteInput.value = "";
	});
});

// Listens for changes in the campaignTitleInput to update the campaign title in the database
campaignTitleInput.addEventListener("blur", () => {
	if (campaignTitleInput.value === "") {
		campaignTitleInput.value = window.CAMPAIGN_DATA.title;
		return;
	}

	fetch("/api/retitle_campaign", {
		method: "POST",
		headers: {
			"accept": "application/json",
			"content-type": "application/json",
		},
		body: JSON.stringify({
			campaign_id: window.CAMPAIGN_DATA.campaign_id,
			new_title: campaignTitleInput.value,
		})
	}).then(response => response.json())
	.then (data => {
		if (!data.error) {
			window.CAMPAIGN_DATA.title = campaignTitleInput.value;
		} else {
			campaignTitleInput.value = window.CAMPAIGN_DATA.title;
		}
	})
});

// Listens for changes in the board's scale to update the draggingToken scale if necessary
new MutationObserver(mutations => {
	for (const mutation of mutations) {
		if (mutation.type === "attributes" && mutation.attributeName === "style") {
			const style = window.getComputedStyle(board);
			draggingToken.style.scale = style.scale
		}
	}
}).observe(board, { "attributes": true });

// Listens for mouse clicks on tokens in the TokenBox to enable dragging them
tokenBox.addEventListener("mousedown", mouseDownEvent => {
	if (mouseDownEvent.button == 0) {
		enableDraggingToken(
			mouseDownEvent.target.closest(".token"),
			mouseDownEvent.clientX,
			mouseDownEvent.clientY
		)
	}
});

// Detects when a token file is uploaded and adds it to the database
tokenUpload.addEventListener("change", () => {
	const file = tokenUpload.files[0];
	let form = new FormData();

	form.append("image", file);
	form.append("campaign_id", window.CAMPAIGN_DATA.campaign_id);

	if (file) {
		fetch("/api/create_token", {
			method: "POST",
			headers: {
				"accept": "application/json",
			},
			body: form
		})
	}
});

document.addEventListener("drop", event => {
	event.preventDefault();
	const file = event.dataTransfer.files[0];
	let form = new FormData();

	form.append("image", file);
	form.append("campaign_id", window.CAMPAIGN_DATA.campaign_id);

	if (file && file.type.startsWith("image/")) {
		fetch("/api/create_map", {
			method: "POST",
			headers: {
				"accept": "application/json",
			},
			body: form
		});
	}
});

document.addEventListener("dragover", event => {
	event.preventDefault();
});

// Listens for mouse clicks and releases to update the mouse button states and add/remove mousemove listeners for dragging
document.addEventListener("mousedown", mouseDownEvent => {
	if (mouseDownEvent.button == 0) {
		isMouse0Down = true;
	} else if (mouseDownEvent.button == 1) {
		isMouse3Down = true;
	}
});

rollDiceButton.addEventListener("click", () => {
	const selectedDice = diceSelector.value;
	const rollCount = parseInt(numOfRolls.value) || 1;
	fetch("/api/roll?sides=" + selectedDice + "&roll_count=" + rollCount + "&campaign_id=" + window.CAMPAIGN_DATA.campaign_id, {
		method: "GET",
		headers: {
			"accept": "application/json",
			"content-type": "application/json",
		},
	})
});

// Listens for mouse releases to update the mouse button states and add/remove mousemove listeners for dragging. Also handles dropping tokens onto the board and saving their data.
document.addEventListener("mouseup", mouseUpEvent => {
	if (mouseUpEvent.button == 0) {
		isMouse0Down = false;
		document.removeEventListener("mousemove", dragToken);

		if (draggingToken.style.display == "block") {
			// draggingToken is currently being dragged
			const boardRect = board.getBoundingClientRect();

			if (mouseUpEvent.clientX >= boardRect.left && mouseUpEvent.clientX <= boardRect.right && mouseUpEvent.clientY >= boardRect.top && mouseUpEvent.clientY <= boardRect.bottom) {
				// mouse was within the board
				let mouseX = (mouseUpEvent.clientX - boardRect.left) / boardScale;
				let mouseY = (mouseUpEvent.clientY - boardRect.top) / boardScale;

				const tokenId = draggingToken.dataset.tokenId || null;
				const tokenData = new TokenData(
					draggingToken.querySelector("img").src,
					mouseX,
					mouseY,
					tokenId
				);

				boardData.addToken(tokenData);
				const boardToken = createBoardTokenElement(tokenData, boardData.tokens.length - 1);
				registerBoardTokenRemoval(boardToken, tokenData.token_id, true);
				board.appendChild(boardToken);
				editActiveToken(window.CAMPAIGN_DATA.campaign_id, tokenData.token_id, true, mouseX, mouseY, boardData.tokens.length - 1, null, boardToken);
			}

			draggingToken.style.display = "none";
		}
	} else if (mouseUpEvent.button == 1) {
		isMouse3Down = false;
		document.removeEventListener("mousemove", dragBoard);
	}
});

loadBoardData(window.TOKEN_DATA);
loadTokensData(window.SAVED_TOKENS);
syncCampaignData(window.CAMPAIGN_DATA);
pollCampaignState();