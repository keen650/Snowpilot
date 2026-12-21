-- SnowPilot Studio Agent Plugin v4.2 (Live Auto-Updating, Paste-Link Ready)
-- Dockable Roblox Studio companion inspired by modern AI coding agents:
--   • Paste your SnowPilot link once & click Connect — auto-normalizes any URL
--   • Automatically detects & applies live updates pushed from SnowPilot
--   • Real-time Place Context awareness (Scripts, Objects, Selection, Output errors)
--   • Autonomous Studio tools with full Ctrl+Z undo:
--       tree, selection, read, write, delete, run_luau, create_ui, playtest_check, check_update
--   • Live Output error watcher & timestamped Activity Log
--   • Built-in "Spawn Test" self-check
--
-- Install (No folders needed!): Create a Script in Studio, paste the SnowPilot
-- loader (or this file), right-click -> "Save as Local Plugin".
-- Setup:  Game Settings -> Security -> Allow HTTP Requests = ON
-- Open:   Click "SnowPilot" in the Plugins ribbon tab.

local HttpService = game:GetService("HttpService")
local ChangeHistoryService = game:GetService("ChangeHistoryService")
local ScriptEditorService = game:GetService("ScriptEditorService")
local Selection = game:GetService("Selection")
local LogService = game:GetService("LogService")

if not plugin then
	warn("[SnowPilot] Do not run in the Command Bar. Right-click a Script containing this code and choose 'Save as Local Plugin', then click SnowPilot in the Plugins tab.")
	return
end

local PLUGIN_VERSION = "4.2.0"
local PLUGIN_HASH = "__SNOWPILOT_PLUGIN_HASH__"
if PLUGIN_HASH == "__SNOWPILOT_PLUGIN_HASH__" then
	PLUGIN_HASH = "local-dev"
end

-- Pre-filled automatically when downloaded from SnowPilot.
local DEFAULT_URL = "__SNOWPILOT_DEFAULT_BRIDGE_URL__"
if DEFAULT_URL == "__SNOWPILOT_DEFAULT_BRIDGE_URL__" then
	DEFAULT_URL = "http://127.0.0.1:34872"
end

-- If a newer cached update was applied previously in this Studio install, keep running it!
if not _G.__SnowPilotSkipCache then
	local cachedHash = plugin:GetSetting("cachedAgentHash")
	local cachedCode = plugin:GetSetting("cachedAgentCode")
	local isEmbeddedPlaceholder = PLUGIN_HASH == "local-dev"
	if
		type(cachedHash) == "string"
		and type(cachedCode) == "string"
		and cachedHash ~= ""
		and cachedHash ~= PLUGIN_HASH
		and #cachedCode > 500
		and (isEmbeddedPlaceholder or string.find(cachedCode, "SnowPilot Studio Agent Plugin", 1, true) ~= nil)
	then
		local bootFn = loadstring(cachedCode)
		if bootFn then
			_G.__SnowPilotSkipCache = true
			local env = setmetatable({ plugin = plugin }, { __index = getfenv(0) })
			setfenv(bootFn, env)
			local okRun, errRun = pcall(bootFn)
			_G.__SnowPilotSkipCache = nil
			if okRun then
				return
			else
				warn("[SnowPilot] Cached update failed, falling back to embedded file:", errRun)
			end
		end
	end
end

-- Shared host so live hot-updates reuse the exact same toolbar button & dock widget
local HOST = _G.__SnowPilotHost
if not HOST then
	local toolbar = plugin:CreateToolbar("SnowPilot")
	local mainButton = toolbar:CreateButton(
		"SnowPilot",
		"Open the SnowPilot AI Studio Agent panel",
		"rbxassetid://4458901886",
		"SnowPilot"
	)
	mainButton.ClickableWhenViewportHidden = true

	local widgetInfo = DockWidgetPluginGuiInfo.new(
		Enum.InitialDockState.Right,
		false,
		false,
		340,
		560,
		290,
		340
	)
	local widget = plugin:CreateDockWidgetPluginGui("SnowPilotAgentWidget", widgetInfo)
	widget.Title = "SnowPilot"
	widget.ZIndexBehavior = Enum.ZIndexBehavior.Sibling

	HOST = {
		plugin = plugin,
		toolbar = toolbar,
		mainButton = mainButton,
		widget = widget,
		cleanup = nil,
		unloadingBound = false,
	}
	_G.__SnowPilotHost = HOST
end

-- Clean up any previously running version before mounting the new UI & loops
if type(HOST.cleanup) == "function" then
	pcall(HOST.cleanup)
	HOST.cleanup = nil
end

local mainButton = HOST.mainButton
local widget = HOST.widget

-- Colors (SnowPilot Midnight Blue)
local C_BG = Color3.fromRGB(6, 13, 26)
local C_CARD = Color3.fromRGB(11, 22, 43)
local C_INPUT = Color3.fromRGB(8, 17, 33)
local C_BORDER = Color3.fromRGB(25, 44, 78)
local C_BLUE = Color3.fromRGB(37, 99, 235)
local C_SKY = Color3.fromRGB(56, 189, 248)
local C_TEXT = Color3.fromRGB(241, 245, 249)
local C_MUTED = Color3.fromRGB(148, 163, 184)
local C_DIM = Color3.fromRGB(100, 116, 139)
local C_GREEN = Color3.fromRGB(74, 222, 128)
local C_AMBER = Color3.fromRGB(251, 191, 36)
local C_RED = Color3.fromRGB(248, 113, 113)
local C_BTN_ALT = Color3.fromRGB(18, 36, 68)

local function normalizeUrl(raw)
	local cleaned = string.gsub(tostring(raw or ""), "^%s+", "")
	cleaned = string.gsub(cleaned, "%s+$", "")
	if cleaned == "" then
		return ""
	end
	-- Strip query strings and hash fragments so any pasted link works cleanly
	cleaned = string.gsub(cleaned, "[?#].*$", "")
	cleaned = string.gsub(cleaned, "/+$", "")
	if not string.match(cleaned, "^https?://") then
		cleaned = "https://" .. cleaned
	end
	local origin = string.match(cleaned, "^(https?://[^/]+)")
	if not origin then
		return cleaned
	end
	-- Keep local Node relay URL as-is
	if string.match(origin, ":34872$") ~= nil then
		return origin
	end
	-- Always map any SnowPilot hosted URL (even /plugins/... or /poll) to /api/bridge/roblox
	return origin .. "/api/bridge/roblox"
end

-- Saved Settings (auto-upgrade stale localhost default when plugin has a real hosted URL)
local savedUrl = plugin:GetSetting("serverUrl")
local initialUrl = savedUrl
if
	(type(savedUrl) ~= "string" or savedUrl == "" or string.match(savedUrl, "127%.0%.0%.1:34872") ~= nil)
	and string.match(DEFAULT_URL, "^https?://") ~= nil
	and string.match(DEFAULT_URL, "127%.0%.0%.1:34872") == nil
then
	initialUrl = DEFAULT_URL
	plugin:SetSetting("serverUrl", normalizeUrl(DEFAULT_URL))
end
local BASE = normalizeUrl(initialUrl or DEFAULT_URL)
local BRIDGE_TOKEN = plugin:GetSetting("bridgeToken") or ""
local autoConnect = plugin:GetSetting("autoConnect") ~= false
local autoUpdate = plugin:GetSetting("autoUpdate") ~= false
local enabled = autoConnect and (plugin:GetSetting("enabled") ~= false)
local watchErrors = plugin:GetSetting("watchErrors") ~= false
local running = true
local updating = false
local failedHashes = {}
local pendingUpdate = nil -- { version, hash }

local ROOTS = {
	"Workspace",
	"ServerScriptService",
	"ServerStorage",
	"ReplicatedStorage",
	"StarterGui",
	"StarterPlayer",
	"StarterPack",
	"Lighting",
}
local SCRIPT_CLASSES = {
	Script = true,
	LocalScript = true,
	ModuleScript = true,
}
local MAX_TREE_LINES = 450
local MAX_READ_CHARS = 40000
local MAX_SCAN = 3000
local MAX_LOGS = 24

local recentErrors = {}
local errorCount = 0

-- UI Helpers
local function addCorner(parent, radius)
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, radius or 8)
	c.Parent = parent
	return c
end

local function addStroke(parent, color, thickness)
	local s = Instance.new("UIStroke")
	s.Color = color or C_BORDER
	s.Thickness = thickness or 1
	s.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	s.Parent = parent
	return s
end

local function addPadding(parent, top, right, bottom, left)
	local p = Instance.new("UIPadding")
	p.PaddingTop = UDim.new(0, top or 10)
	p.PaddingRight = UDim.new(0, right or top or 10)
	p.PaddingBottom = UDim.new(0, bottom or top or 10)
	p.PaddingLeft = UDim.new(0, left or right or top or 10)
	p.Parent = parent
	return p
end

local function makeCard(parent, order, bgColor, strokeColor)
	local f = Instance.new("Frame")
	f.LayoutOrder = order
	f.Size = UDim2.new(1, 0, 0, 0)
	f.AutomaticSize = Enum.AutomaticSize.Y
	f.BackgroundColor3 = bgColor or C_CARD
	f.BorderSizePixel = 0
	f.Parent = parent
	addCorner(f, 10)
	addStroke(f, strokeColor or C_BORDER, 1)
	addPadding(f, 10, 11, 10, 11)
	local l = Instance.new("UIListLayout")
	l.Padding = UDim.new(0, 7)
	l.SortOrder = Enum.SortOrder.LayoutOrder
	l.Parent = f
	return f
end

local function makeButton(parent, text, bgColor, textColor, height, widthScale, widthOffset)
	local b = Instance.new("TextButton")
	b.Size = UDim2.new(widthScale or 1, widthOffset or 0, 0, height or 30)
	b.BackgroundColor3 = bgColor or C_BTN_ALT
	b.TextColor3 = textColor or C_TEXT
	b.Text = text
	b.Font = Enum.Font.GothamBold
	b.TextSize = 11
	b.AutoButtonColor = true
	b.BorderSizePixel = 0
	b.Parent = parent
	addCorner(b, 7)
	return b
end

-- Root Scrolling Container
local root = Instance.new("ScrollingFrame")
root.Size = UDim2.fromScale(1, 1)
root.BackgroundColor3 = C_BG
root.BorderSizePixel = 0
root.ScrollBarThickness = 4
root.ScrollBarImageColor3 = Color3.fromRGB(51, 80, 130)
root.CanvasSize = UDim2.new(0, 0, 0, 0)
root.AutomaticCanvasSize = Enum.AutomaticSize.Y
root.Parent = widget
addPadding(root, 12, 10, 14, 10)

local rootLayout = Instance.new("UIListLayout")
rootLayout.Padding = UDim.new(0, 10)
rootLayout.SortOrder = Enum.SortOrder.LayoutOrder
rootLayout.Parent = root

-- 1. Brand Header + Live Status Pill
local headerCard = Instance.new("Frame")
headerCard.LayoutOrder = 1
headerCard.Size = UDim2.new(1, 0, 0, 44)
headerCard.BackgroundTransparency = 1
headerCard.Parent = root

local brandBox = Instance.new("Frame")
brandBox.Size = UDim2.new(0, 34, 0, 34)
brandBox.Position = UDim2.new(0, 0, 0.5, -17)
brandBox.BackgroundColor3 = Color3.fromRGB(16, 40, 84)
brandBox.BorderSizePixel = 0
brandBox.Parent = headerCard
addCorner(brandBox, 9)
addStroke(brandBox, C_SKY, 1)

local brandGlyph = Instance.new("TextLabel")
brandGlyph.Size = UDim2.fromScale(1, 1)
brandGlyph.BackgroundTransparency = 1
brandGlyph.Text = "S"
brandGlyph.TextColor3 = C_SKY
brandGlyph.Font = Enum.Font.GothamBlack
brandGlyph.TextSize = 18
brandGlyph.Parent = brandBox

local brandTitle = Instance.new("TextLabel")
brandTitle.Size = UDim2.new(1, -135, 0, 19)
brandTitle.Position = UDim2.new(0, 44, 0, 4)
brandTitle.BackgroundTransparency = 1
brandTitle.Text = "SnowPilot"
brandTitle.TextColor3 = C_TEXT
brandTitle.TextXAlignment = Enum.TextXAlignment.Left
brandTitle.Font = Enum.Font.GothamBold
brandTitle.TextSize = 15
brandTitle.Parent = headerCard

local brandSub = Instance.new("TextLabel")
brandSub.Size = UDim2.new(1, -135, 0, 14)
brandSub.Position = UDim2.new(0, 44, 0, 23)
brandSub.BackgroundTransparency = 1
brandSub.Text = "v" .. PLUGIN_VERSION .. " · Live Sync"
brandSub.TextColor3 = C_DIM
brandSub.TextXAlignment = Enum.TextXAlignment.Left
brandSub.Font = Enum.Font.Gotham
brandSub.TextSize = 10
brandSub.Parent = headerCard

local statusPill = Instance.new("Frame")
statusPill.Size = UDim2.new(0, 92, 0, 24)
statusPill.Position = UDim2.new(1, -92, 0.5, -12)
statusPill.BackgroundColor3 = Color3.fromRGB(15, 29, 54)
statusPill.BorderSizePixel = 0
statusPill.Parent = headerCard
addCorner(statusPill, 12)
addStroke(statusPill, C_BORDER, 1)

local statusDot = Instance.new("Frame")
statusDot.Size = UDim2.new(0, 7, 0, 7)
statusDot.Position = UDim2.new(0, 9, 0.5, -3.5)
statusDot.BackgroundColor3 = C_AMBER
statusDot.BorderSizePixel = 0
statusDot.Parent = statusPill
addCorner(statusDot, 4)

local statusPillText = Instance.new("TextLabel")
statusPillText.Size = UDim2.new(1, -22, 1, 0)
statusPillText.Position = UDim2.new(0, 20, 0, 0)
statusPillText.BackgroundTransparency = 1
statusPillText.Text = "Waiting"
statusPillText.TextColor3 = C_TEXT
statusPillText.TextXAlignment = Enum.TextXAlignment.Left
statusPillText.Font = Enum.Font.GothamBold
statusPillText.TextSize = 10
statusPillText.Parent = statusPill

-- 2. Live Update Banner (hidden until a newer SnowPilot version is detected)
local updateCard = makeCard(root, 2, Color3.fromRGB(12, 34, 68), C_SKY)
updateCard.Visible = false

local updateTitle = Instance.new("TextLabel")
updateTitle.LayoutOrder = 1
updateTitle.Size = UDim2.new(1, 0, 0, 18)
updateTitle.BackgroundTransparency = 1
updateTitle.Text = "Update available!"
updateTitle.TextColor3 = C_SKY
updateTitle.TextXAlignment = Enum.TextXAlignment.Left
updateTitle.Font = Enum.Font.GothamBold
updateTitle.TextSize = 12
updateTitle.Parent = updateCard

local updateDesc = Instance.new("TextLabel")
updateDesc.LayoutOrder = 2
updateDesc.Size = UDim2.new(1, 0, 0, 0)
updateDesc.AutomaticSize = Enum.AutomaticSize.Y
updateDesc.BackgroundTransparency = 1
updateDesc.TextWrapped = true
updateDesc.Text = "A newer SnowPilot Studio Agent is ready to install right inside Studio."
updateDesc.TextColor3 = C_TEXT
updateDesc.TextXAlignment = Enum.TextXAlignment.Left
updateDesc.Font = Enum.Font.Gotham
updateDesc.TextSize = 10
updateDesc.Parent = updateCard

local applyUpdateBtn = makeButton(updateCard, "Install Update Now", C_BLUE, Color3.new(1, 1, 1), 28, 1, 0)
applyUpdateBtn.LayoutOrder = 3

-- 3. Connection Card
local connCard = makeCard(root, 3)

local connTitle = Instance.new("TextLabel")
connTitle.LayoutOrder = 1
connTitle.Size = UDim2.new(1, 0, 0, 16)
connTitle.BackgroundTransparency = 1
connTitle.Text = "PASTE SNOWPILOT LINK & CONNECT"
connTitle.TextColor3 = C_DIM
connTitle.TextXAlignment = Enum.TextXAlignment.Left
connTitle.Font = Enum.Font.GothamBold
connTitle.TextSize = 10
connTitle.Parent = connCard

local urlBox = Instance.new("TextBox")
urlBox.LayoutOrder = 2
urlBox.Size = UDim2.new(1, 0, 0, 32)
urlBox.BackgroundColor3 = C_INPUT
urlBox.TextColor3 = C_TEXT
urlBox.PlaceholderText = "Paste https://ais-pre-...run.app and press Enter"
urlBox.PlaceholderColor3 = C_DIM
urlBox.Text = BASE
urlBox.ClearTextOnFocus = false
urlBox.TextTruncate = Enum.TextTruncate.AtEnd
urlBox.Font = Enum.Font.Code
urlBox.TextSize = 10
urlBox.BorderSizePixel = 0
urlBox.Parent = connCard
addCorner(urlBox, 6)
addStroke(urlBox, C_BORDER, 1)
addPadding(urlBox, 0, 8, 0, 8)

local statusDetail = Instance.new("TextLabel")
statusDetail.LayoutOrder = 3
statusDetail.Size = UDim2.new(1, 0, 0, 0)
statusDetail.AutomaticSize = Enum.AutomaticSize.Y
statusDetail.BackgroundTransparency = 1
statusDetail.TextWrapped = true
statusDetail.Text = enabled and "Ready to connect to SnowPilot." or "Paused — click Connect to start."
statusDetail.TextColor3 = C_MUTED
statusDetail.TextXAlignment = Enum.TextXAlignment.Left
statusDetail.Font = Enum.Font.Gotham
statusDetail.TextSize = 11
statusDetail.Parent = connCard

local connBtns = Instance.new("Frame")
connBtns.LayoutOrder = 4
connBtns.Size = UDim2.new(1, 0, 0, 32)
connBtns.BackgroundTransparency = 1
connBtns.Parent = connCard
local connBtnLayout = Instance.new("UIListLayout")
connBtnLayout.FillDirection = Enum.FillDirection.Horizontal
connBtnLayout.Padding = UDim.new(0, 7)
connBtnLayout.Parent = connBtns

local connectBtn = makeButton(connBtns, enabled and "Save & Reconnect" or "Connect", C_BLUE, Color3.new(1, 1, 1), 32, 0.64, -3.5)
local testBtn = makeButton(connBtns, "Test", C_BTN_ALT, C_SKY, 32, 0.36, -3.5)

local toggleRow = Instance.new("Frame")
toggleRow.LayoutOrder = 5
toggleRow.Size = UDim2.new(1, 0, 0, 22)
toggleRow.BackgroundTransparency = 1
toggleRow.Parent = connCard
local trLayout = Instance.new("UIListLayout")
trLayout.FillDirection = Enum.FillDirection.Horizontal
trLayout.Padding = UDim.new(0, 6)
trLayout.Parent = toggleRow

local pauseBtn = makeButton(toggleRow, enabled and "Pause" or "Resume", C_INPUT, C_MUTED, 22, 1 / 3, -4)
pauseBtn.TextSize = 9
addStroke(pauseBtn, C_BORDER, 1)

local autoBtn = makeButton(toggleRow, autoConnect and "Auto-link: ON" or "Auto-link: OFF", C_INPUT, autoConnect and C_SKY or C_DIM, 22, 1 / 3, -4)
autoBtn.TextSize = 9
addStroke(autoBtn, C_BORDER, 1)

local autoUpdBtn = makeButton(toggleRow, autoUpdate and "Auto-upd: ON" or "Auto-upd: OFF", C_INPUT, autoUpdate and C_GREEN or C_DIM, 22, 1 / 3, -4)
autoUpdBtn.TextSize = 9
addStroke(autoUpdBtn, C_BORDER, 1)

-- 4. Live Place Context Card
local ctxCard = makeCard(root, 4)

local ctxHeader = Instance.new("TextLabel")
ctxHeader.LayoutOrder = 1
ctxHeader.Size = UDim2.new(1, 0, 0, 16)
ctxHeader.BackgroundTransparency = 1
ctxHeader.Text = "PLACE CONTEXT"
ctxHeader.TextColor3 = C_DIM
ctxHeader.TextXAlignment = Enum.TextXAlignment.Left
ctxHeader.Font = Enum.Font.GothamBold
ctxHeader.TextSize = 10
ctxHeader.Parent = ctxCard

local statsRow = Instance.new("Frame")
statsRow.LayoutOrder = 2
statsRow.Size = UDim2.new(1, 0, 0, 44)
statsRow.BackgroundTransparency = 1
statsRow.Parent = ctxCard
local statsLayout = Instance.new("UIListLayout")
statsLayout.FillDirection = Enum.FillDirection.Horizontal
statsLayout.Padding = UDim.new(0, 6)
statsLayout.Parent = statsRow

local function makeStatTile(label)
	local tile = Instance.new("Frame")
	tile.Size = UDim2.new(1 / 3, -4, 1, 0)
	tile.BackgroundColor3 = C_INPUT
	tile.BorderSizePixel = 0
	tile.Parent = statsRow
	addCorner(tile, 7)
	addStroke(tile, C_BORDER, 1)
	local val = Instance.new("TextLabel")
	val.Size = UDim2.new(1, 0, 0, 22)
	val.Position = UDim2.new(0, 0, 0, 4)
	val.BackgroundTransparency = 1
	val.Text = "0"
	val.TextColor3 = C_TEXT
	val.Font = Enum.Font.GothamBold
	val.TextSize = 15
	val.Parent = tile
	local cap = Instance.new("TextLabel")
	cap.Size = UDim2.new(1, 0, 0, 14)
	cap.Position = UDim2.new(0, 0, 0, 26)
	cap.BackgroundTransparency = 1
	cap.Text = label
	cap.TextColor3 = C_DIM
	cap.Font = Enum.Font.Gotham
	cap.TextSize = 9
	cap.Parent = tile
	return val
end

local scriptsStat = makeStatTile("Scripts")
local objectsStat = makeStatTile("Objects")
local errorsStat = makeStatTile("Errors")

local selectionLabel = Instance.new("TextLabel")
selectionLabel.LayoutOrder = 3
selectionLabel.Size = UDim2.new(1, 0, 0, 16)
selectionLabel.BackgroundTransparency = 1
selectionLabel.Text = "Selected: Nothing selected"
selectionLabel.TextColor3 = C_MUTED
selectionLabel.TextXAlignment = Enum.TextXAlignment.Left
selectionLabel.TextTruncate = Enum.TextTruncate.AtEnd
selectionLabel.Font = Enum.Font.Gotham
selectionLabel.TextSize = 10
selectionLabel.Parent = ctxCard

local quickRow = Instance.new("Frame")
quickRow.LayoutOrder = 4
quickRow.Size = UDim2.new(1, 0, 0, 28)
quickRow.BackgroundTransparency = 1
quickRow.Parent = ctxCard
local quickLayout = Instance.new("UIListLayout")
quickLayout.FillDirection = Enum.FillDirection.Horizontal
quickLayout.Padding = UDim.new(0, 6)
quickLayout.Parent = quickRow

local syncBtn = makeButton(quickRow, "Sync Place", C_BTN_ALT, C_SKY, 28, 1 / 3, -4)
syncBtn.TextSize = 10
local checkBtn = makeButton(quickRow, "Check Scripts", C_BTN_ALT, C_TEXT, 28, 1 / 3, -4)
checkBtn.TextSize = 10
local spawnBtn = makeButton(quickRow, "Spawn Test", C_BTN_ALT, C_GREEN, 28, 1 / 3, -4)
spawnBtn.TextSize = 10

-- 5. Live Activity Log Card
local logCard = makeCard(root, 5)

local logTop = Instance.new("Frame")
logTop.LayoutOrder = 1
logTop.Size = UDim2.new(1, 0, 0, 16)
logTop.BackgroundTransparency = 1
logTop.Parent = logCard

local logTitle = Instance.new("TextLabel")
logTitle.Size = UDim2.new(1, -50, 1, 0)
logTitle.BackgroundTransparency = 1
logTitle.Text = "ACTIVITY LOG"
logTitle.TextColor3 = C_DIM
logTitle.TextXAlignment = Enum.TextXAlignment.Left
logTitle.Font = Enum.Font.GothamBold
logTitle.TextSize = 10
logTitle.Parent = logTop

local clearLogBtn = Instance.new("TextButton")
clearLogBtn.Size = UDim2.new(0, 44, 1, 0)
clearLogBtn.Position = UDim2.new(1, -44, 0, 0)
clearLogBtn.BackgroundTransparency = 1
clearLogBtn.Text = "Clear"
clearLogBtn.TextColor3 = C_SKY
clearLogBtn.TextXAlignment = Enum.TextXAlignment.Right
clearLogBtn.Font = Enum.Font.GothamMedium
clearLogBtn.TextSize = 10
clearLogBtn.Parent = logTop

local logList = Instance.new("Frame")
logList.LayoutOrder = 2
logList.Size = UDim2.new(1, 0, 0, 0)
logList.AutomaticSize = Enum.AutomaticSize.Y
logList.BackgroundTransparency = 1
logList.Parent = logCard
local logLayout = Instance.new("UIListLayout")
logLayout.Padding = UDim.new(0, 4)
logLayout.SortOrder = Enum.SortOrder.LayoutOrder
logLayout.Parent = logList

local logOrderCounter = 0
local logEntries = {}

local function pushLog(message, color)
	if not logList or not logList.Parent then
		return
	end
	logOrderCounter -= 1
	local stamp = os.date("%H:%M:%S")
	local row = Instance.new("TextLabel")
	row.LayoutOrder = logOrderCounter
	row.Size = UDim2.new(1, 0, 0, 0)
	row.AutomaticSize = Enum.AutomaticSize.Y
	row.BackgroundColor3 = C_INPUT
	row.BorderSizePixel = 0
	row.TextWrapped = true
	row.Text = "[" .. stamp .. "] " .. tostring(message)
	row.TextColor3 = color or C_MUTED
	row.TextXAlignment = Enum.TextXAlignment.Left
	row.Font = Enum.Font.Code
	row.TextSize = 10
	row.Parent = logList
	addCorner(row, 5)
	addPadding(row, 5, 7, 5, 7)
	table.insert(logEntries, 1, row)
	while #logEntries > MAX_LOGS do
		local old = table.remove(logEntries)
		if old and old.Parent then
			old:Destroy()
		end
	end
end

clearLogBtn.MouseButton1Click:Connect(function()
	for _, row in ipairs(logEntries) do
		if row and row.Parent then
			row:Destroy()
		end
	end
	logEntries = {}
end)

local function setStatus(pillText, detailText, color)
	if not statusPillText or not statusPillText.Parent then
		return
	end
	statusPillText.Text = pillText
	statusDot.BackgroundColor3 = color or C_AMBER
	statusDetail.Text = detailText
	statusDetail.TextColor3 = color == C_GREEN and C_GREEN or (color == C_RED and C_RED or C_MUTED)
end

-- Core Helpers
local function buildHeaders()
	local h = {
		["x-snowpilot"] = "1",
		["x-snowpilot-version"] = PLUGIN_VERSION,
		["x-snowpilot-hash"] = PLUGIN_HASH,
		["content-type"] = "application/json",
	}
	if BRIDGE_TOKEN ~= "" then
		h["x-snowpilot-token"] = BRIDGE_TOKEN
	end
	return h
end

local function fail(message)
	error(message, 0)
end

local function findInstance(path)
	local current
	for part in string.gmatch(path, "[^/]+") do
		if not current then
			local ok, service = pcall(game.GetService, game, part)
			current = ok and service or game:FindFirstChild(part)
		else
			current = current:FindFirstChild(part)
		end
		if not current then
			return nil
		end
	end
	return current
end

local function pathOf(instance)
	local names = {}
	while instance and instance ~= game do
		table.insert(names, 1, instance.Name)
		instance = instance.Parent
	end
	return table.concat(names, "/")
end

local function setScriptSource(scriptObj, source)
	local ok = pcall(function()
		ScriptEditorService:UpdateSourceAsync(scriptObj, function()
			return source
		end)
	end)
	if not ok then
		scriptObj.Source = source
	end
end

local function withUndo(label, fn)
	local okRec, recording = pcall(function()
		return ChangeHistoryService:TryBeginRecording("SnowPilot: " .. label)
	end)
	if not okRec then
		recording = nil
	end
	local ok, result = pcall(fn)
	if recording then
		ChangeHistoryService:FinishRecording(
			recording,
			ok and Enum.FinishRecordingOperation.Commit or Enum.FinishRecordingOperation.Cancel
		)
	end
	if not ok then
		fail(tostring(result))
	end
	return result
end

local function scanPlaceStats()
	local scriptCount = 0
	local objCount = 0
	local scanned = 0
	for _, rootName in ipairs(ROOTS) do
		local ok, svc = pcall(game.GetService, game, rootName)
		if ok and svc then
			local list = svc:GetDescendants()
			for _, inst in ipairs(list) do
				scanned += 1
				if scanned > MAX_SCAN then
					break
				end
				if rootName == "Workspace" then
					objCount += 1
				end
				if inst:IsA("LuaSourceContainer") then
					scriptCount += 1
				end
			end
		end
		if scanned > MAX_SCAN then
			break
		end
	end
	return scriptCount, objCount
end

local function refreshContextUI()
	if not scriptsStat or not scriptsStat.Parent then
		return
	end
	local scriptCount, objCount = scanPlaceStats()
	scriptsStat.Text = tostring(scriptCount)
	objectsStat.Text = tostring(objCount)
	errorsStat.Text = tostring(errorCount)
	errorsStat.TextColor3 = errorCount > 0 and C_RED or C_TEXT

	local selected = Selection:Get()
	if #selected == 0 then
		selectionLabel.Text = "Selected: Nothing selected"
	elseif #selected == 1 then
		selectionLabel.Text = "Selected: " .. selected[1].Name .. " [" .. selected[1].ClassName .. "]"
	else
		selectionLabel.Text = "Selected: " .. tostring(#selected) .. " objects"
	end
end

-- Live Self-Updater
local function applyRemoteUpdate(targetHash, targetVersion)
	if updating or not running or BASE == "" then
		return false, "Updater busy."
	end
	if targetHash and failedHashes[targetHash] then
		return false, "Previously failed hash."
	end
	updating = true
	pushLog("Downloading SnowPilot update v" .. tostring(targetVersion or "latest") .. "...", C_SKY)

	local okReq, resp = pcall(function()
		return HttpService:RequestAsync({
			Url = BASE .. "/agent",
			Method = "GET",
			Headers = buildHeaders(),
		})
	end)
	if not okReq or not resp.Success then
		updating = false
		pushLog("Update download failed.", C_RED)
		return false, "Update download failed."
	end

	local code = tostring(resp.Body or "")
	if #code < 500 or #code > 150000 or string.find(code, "SnowPilot Studio Agent Plugin", 1, true) == nil then
		updating = false
		if targetHash then failedHashes[targetHash] = true end
		pushLog("Update rejected (invalid plugin code).", C_RED)
		return false, "Invalid plugin payload."
	end

	local nextFn, syntaxErr = loadstring(code)
	if not nextFn then
		updating = false
		if targetHash then failedHashes[targetHash] = true end
		pushLog("Update syntax error: " .. tostring(syntaxErr), C_RED)
		return false, tostring(syntaxErr)
	end

	local newHash = tostring(
		(resp.Headers and (resp.Headers["x-snowpilot-latest-hash"] or resp.Headers["X-SnowPilot-Latest-Hash"]))
			or targetHash
			or ""
	)
	if newHash ~= "" then
		plugin:SetSetting("cachedAgentHash", newHash)
		plugin:SetSetting("cachedAgentCode", code)
	end

	-- Hand off cleanly to the new version
	_G.__SnowPilotSkipCache = true
	local env = setmetatable({ plugin = plugin }, { __index = getfenv(0) })
	setfenv(nextFn, env)
	local okRun, runErr = pcall(nextFn)
	_G.__SnowPilotSkipCache = nil
	updating = false

	if not okRun then
		if targetHash then failedHashes[targetHash] = true end
		warn("[SnowPilot] Hot-update failed:", runErr)
		return false, tostring(runErr)
	end
	return true, "Updated to v" .. tostring(targetVersion or "latest")
end

local function checkVersionRemote(forceApply)
	if BASE == "" then
		return false, "No Bridge URL set."
	end
	local ok, resp = pcall(function()
		return HttpService:RequestAsync({
			Url = BASE .. "/version",
			Method = "GET",
			Headers = buildHeaders(),
		})
	end)
	if not ok or not resp.Success then
		return false, "Could not check for updates."
	end
	local dec, info = pcall(HttpService.JSONDecode, HttpService, resp.Body or "")
	if not dec or type(info) ~= "table" or not info.hash then
		return false, "Invalid version response."
	end
	if info.hash ~= PLUGIN_HASH then
		pendingUpdate = { hash = info.hash, version = info.version or "latest" }
		updateTitle.Text = "Update ready: v" .. tostring(pendingUpdate.version)
		updateDesc.Text = "SnowPilot pushed a newer plugin build (" .. string.sub(info.hash, 1, 8) .. "). Click Install to apply live."
		updateCard.Visible = true
		if forceApply or (autoUpdate and not failedHashes[info.hash]) then
			return applyRemoteUpdate(info.hash, info.version)
		end
		return true, "Update available: v" .. tostring(pendingUpdate.version)
	end
	updateCard.Visible = false
	pendingUpdate = nil
	return true, "Up to date (v" .. PLUGIN_VERSION .. ")"
end

local function inspectPollHeaders(headers)
	if type(headers) ~= "table" then
		return
	end
	local latestHash = headers["x-snowpilot-latest-hash"] or headers["X-SnowPilot-Latest-Hash"]
	local latestVer = headers["x-snowpilot-latest-version"] or headers["X-SnowPilot-Latest-Version"]
	if type(latestHash) == "string" and latestHash ~= "" and latestHash ~= PLUGIN_HASH and not failedHashes[latestHash] then
		pendingUpdate = { hash = latestHash, version = latestVer or "latest" }
		if updateCard and updateCard.Parent then
			updateTitle.Text = "Update ready: v" .. tostring(pendingUpdate.version)
			updateDesc.Text = "New SnowPilot update (" .. string.sub(latestHash, 1, 8) .. ") detected automatically."
			updateCard.Visible = true
		end
		if autoUpdate and not updating then
			task.spawn(function()
				applyRemoteUpdate(latestHash, latestVer)
			end)
		end
	end
end

-- Studio Tools exposed to SnowPilot AI
local tools = {}

function tools.tree()
	local lines = {}
	for _, rootName in ipairs(ROOTS) do
		local maxDepth = (rootName == "Workspace" or rootName == "Lighting") and 3 or 6
		local function walk(instance, depth)
			if #lines >= MAX_TREE_LINES then
				return
			end
			table.insert(lines, pathOf(instance) .. " [" .. instance.ClassName .. "]")
			if depth < maxDepth then
				for _, child in ipairs(instance:GetChildren()) do
					walk(child, depth + 1)
				end
			end
		end
		local ok, svc = pcall(game.GetService, game, rootName)
		if ok and svc then
			walk(svc, 0)
		end
	end
	return table.concat(lines, "\n")
end

function tools.selection()
	local selected = Selection:Get()
	if #selected == 0 then
		return "Nothing selected in Studio."
	end
	local out = {}
	for _, inst in ipairs(selected) do
		local line = pathOf(inst) .. " [" .. inst.ClassName .. "]"
		if inst:IsA("BasePart") then
			line = line .. string.format(" pos=(%.1f,%.1f,%.1f) size=(%.1f,%.1f,%.1f)", inst.Position.X, inst.Position.Y, inst.Position.Z, inst.Size.X, inst.Size.Y, inst.Size.Z)
		elseif inst:IsA("LuaSourceContainer") then
			local okSrc, src = pcall(function() return inst.Source end)
			if okSrc then
				line = line .. " (" .. tostring(#src) .. " chars)"
			end
		end
		table.insert(out, line)
	end
	return table.concat(out, "\n")
end

function tools.read(cmd)
	local inst = findInstance(cmd.path)
	if not inst then
		fail("Not found: " .. tostring(cmd.path))
	end
	if not inst:IsA("LuaSourceContainer") then
		fail("That object is not a script.")
	end
	return string.sub(inst.Source, 1, MAX_READ_CHARS)
end

function tools.write(cmd)
	if type(cmd.source) ~= "string" then
		fail("No Luau source provided.")
	end
	return withUndo("Write " .. tostring(cmd.path), function()
		local inst = findInstance(cmd.path)
		if inst then
			if not inst:IsA("LuaSourceContainer") then
				fail("Target is not a script.")
			end
			setScriptSource(inst, cmd.source)
			return "Updated " .. cmd.path .. " (Ctrl+Z to undo)"
		end
		local className = cmd.class or "Script"
		if not SCRIPT_CLASSES[className] then
			fail("Class must be Script, LocalScript, or ModuleScript.")
		end
		local parentPath, name = string.match(cmd.path, "^(.*)/([^/]+)$")
		local parent = parentPath and findInstance(parentPath)
		if not parent then
			fail("Parent folder not found: " .. tostring(parentPath))
		end
		local created = Instance.new(className)
		created.Name = name
		created.Source = cmd.source
		created.Parent = parent
		return "Created " .. cmd.path .. " (Ctrl+Z to undo)"
	end)
end

function tools.delete(cmd)
	return withUndo("Delete " .. tostring(cmd.path), function()
		local inst = findInstance(cmd.path)
		if not inst then
			fail("Not found: " .. tostring(cmd.path))
		end
		inst:Destroy()
		return "Deleted " .. tostring(cmd.path) .. " (Ctrl+Z to undo)"
	end)
end

function tools.create_ui(cmd)
	if type(cmd.source) == "string" and cmd.source ~= "" then
		return tools.run_luau({ source = cmd.source, label = cmd.label or "Create UI" })
	end
	return withUndo("Create UI", function()
		local starterGui = game:GetService("StarterGui")
		local name = tostring(cmd.label or "SnowPilotGui"):gsub("[^%w_]", "")
		if name == "" then name = "SnowPilotGui" end
		local sg = Instance.new("ScreenGui")
		sg.Name = name
		sg.ResetOnSpawn = false
		sg.Parent = starterGui
		local panel = Instance.new("Frame")
		panel.Name = "MainFrame"
		panel.Size = UDim2.new(0, 320, 0, 180)
		panel.Position = UDim2.new(0.5, -160, 0.5, -90)
		panel.BackgroundColor3 = Color3.fromRGB(11, 22, 43)
		panel.BorderSizePixel = 0
		panel.Parent = sg
		addCorner(panel, 12)
		Selection:Set({ sg })
		return "Created StarterGui/" .. name .. " (Ctrl+Z to undo)"
	end)
end

function tools.playtest_check()
	local total = 0
	local issues = {}
	for _, rootName in ipairs(ROOTS) do
		local okSvc, svc = pcall(game.GetService, game, rootName)
		if okSvc and svc then
			for _, inst in ipairs(svc:GetDescendants()) do
				if inst:IsA("LuaSourceContainer") then
					total += 1
					local okSrc, src = pcall(function() return inst.Source end)
					if okSrc and src ~= "" then
						local fn, syntaxErr = loadstring(src)
						if not fn then
							table.insert(issues, pathOf(inst) .. ": " .. tostring(syntaxErr))
						end
					end
				end
			end
		end
	end
	if #issues == 0 then
		return string.format("Checked %d scripts — 0 syntax errors found. Recent output errors: %d.", total, errorCount)
	end
	return string.format("Checked %d scripts — %d syntax error(s):\n%s", total, #issues, table.concat(issues, "\n"))
end

function tools.check_update()
	local ok, msg = checkVersionRemote(true)
	if not ok then
		fail(tostring(msg))
	end
	return tostring(msg)
end

function tools.run_luau(cmd)
	if type(cmd.source) ~= "string" then
		fail("No Luau snippet provided.")
	end
	return withUndo(cmd.label or "Run AI Build Script", function()
		local chunk, err = loadstring(cmd.source)
		if not chunk then
			fail("Luau syntax error: " .. tostring(err))
		end
		local result = chunk()
		return result ~= nil and tostring(result) or "Executed in Studio (Ctrl+Z to undo)"
	end)
end

-- Sync Context to SnowPilot
local function syncContextToServer()
	local scriptCount, objCount = scanPlaceStats()
	local selectedNames = {}
	for _, inst in ipairs(Selection:Get()) do
		table.insert(selectedNames, pathOf(inst) .. " [" .. inst.ClassName .. "]")
	end
	local treeText = tools.tree()
	local ok, response = pcall(function()
		return HttpService:RequestAsync({
			Url = BASE .. "/context",
			Method = "POST",
			Headers = buildHeaders(),
			Body = HttpService:JSONEncode({
				placeName = game.Name ~= "" and game.Name or "Roblox Place",
				scriptCount = scriptCount,
				workspaceCount = objCount,
				errorCount = errorCount,
				selection = selectedNames,
				recentErrors = recentErrors,
				tree = string.sub(treeText, 1, 15000),
			}),
		})
	end)
	if ok and response.Success then
		pushLog(string.format("Synced place (%d scripts, %d objects)", scriptCount, objCount), C_SKY)
		return true
	end
	return false
end

local function handleCommand(command)
	local toolName = tostring(command.tool or "unknown")
	pushLog("Running " .. (command.label or toolName) .. "...", C_SKY)
	local tool = tools[toolName]
	local ok, data = pcall(function()
		if not tool then
			fail("Unknown SnowPilot tool: " .. toolName)
		end
		return tool(command)
	end)
	if ok then
		pushLog("Done: " .. (command.label or toolName), C_GREEN)
	else
		pushLog("Error: " .. tostring(data), C_RED)
	end
	pcall(function()
		HttpService:RequestAsync({
			Url = BASE .. "/result",
			Method = "POST",
			Headers = buildHeaders(),
			Body = HttpService:JSONEncode({
				id = command.id,
				ok = ok,
				data = ok and data or tostring(data),
			}),
		})
	end)
	refreshContextUI()
end

local function pollOnce()
	if BASE == "" then
		return false, "Paste your SnowPilot link above and click Connect."
	end
	local ok, response = pcall(function()
		return HttpService:RequestAsync({
			Url = BASE .. "/poll?wait=4",
			Method = "GET",
			Headers = buildHeaders(),
		})
	end)
	if not ok then
		local errStr = tostring(response)
		local lower = string.lower(errStr)
		if string.find(lower, "http requests are not enabled") then
			return false, "HTTP Requests OFF — open Game Settings -> Security -> Allow HTTP Requests."
		end
		if string.find(lower, "connectfail") or string.find(lower, "connection refused") then
			return false, "Can't reach " .. BASE .. " (check your link or publish the app first)."
		end
		return false, "Request error: " .. string.sub(errStr, 1, 90)
	end
	if not response.Success then
		local bodyLower = string.lower(string.sub(tostring(response.Body or ""), 1, 300))
		if response.StatusCode == 401 or response.StatusCode == 403 or string.find(bodyLower, "accounts.google.com") then
			return false, "Private link blocked — click Publish and paste your ais-pre-... link instead of ais-dev-..."
		end
		return false, "HTTP " .. tostring(response.StatusCode) .. " from bridge."
	end
	inspectPollHeaders(response.Headers)
	local bodyText = tostring(response.Body or "")
	local decoded, payload = pcall(HttpService.JSONDecode, HttpService, bodyText)
	if not decoded or type(payload) ~= "table" then
		local bodyLower = string.lower(string.sub(bodyText, 1, 400))
		if string.find(bodyLower, "accounts.google.com") or string.find(bodyLower, "sign in") then
			return false, "Got a Google sign-in page — click Publish in AI Studio and paste your ais-pre-... link."
		end
		return false, "Wrong URL (got HTML instead of JSON). Paste your Published SnowPilot app link."
	end
	return true, payload
end

-- Event Connections
local clickConn = mainButton.Click:Connect(function()
	widget.Enabled = not widget.Enabled
	mainButton:SetActive(widget.Enabled)
	if widget.Enabled then
		refreshContextUI()
	end
end)

local widgetConn = widget:GetPropertyChangedSignal("Enabled"):Connect(function()
	mainButton:SetActive(widget.Enabled)
end)

local selConn = Selection.SelectionChanged:Connect(function()
	refreshContextUI()
end)

local logConn = LogService.MessageOut:Connect(function(message, messageType)
	if not watchErrors then
		return
	end
	if messageType == Enum.MessageType.MessageError then
		errorCount += 1
		table.insert(recentErrors, 1, string.sub(tostring(message), 1, 200))
		while #recentErrors > 8 do
			table.remove(recentErrors)
		end
		if errorsStat and errorsStat.Parent then
			errorsStat.Text = tostring(errorCount)
			errorsStat.TextColor3 = C_RED
		end
	end
end)

applyUpdateBtn.MouseButton1Click:Connect(function()
	if pendingUpdate then
		task.spawn(function()
			applyRemoteUpdate(pendingUpdate.hash, pendingUpdate.version)
		end)
	end
end)

local function doConnect()
	local cleaned = normalizeUrl(urlBox.Text)
	if cleaned == "" then
		setStatus("Invalid URL", "Paste your SnowPilot link (https://ais-pre-...run.app).", C_RED)
		return
	end
	BASE = cleaned
	urlBox.Text = BASE
	plugin:SetSetting("serverUrl", BASE)
	enabled = true
	plugin:SetSetting("enabled", true)
	pauseBtn.Text = "Pause"
	connectBtn.Text = "Save & Reconnect"
	setStatus("Connecting", "Connecting to " .. BASE .. "...", C_SKY)
	task.spawn(function()
		local ok, result = pollOnce()
		if ok then
			setStatus("Connected", "Live link active with SnowPilot.", C_GREEN)
			pushLog("Connected to " .. BASE, C_GREEN)
			syncContextToServer()
			if type(result) == "table" and result.id then
				handleCommand(result)
			end
		else
			setStatus("Offline", tostring(result), C_AMBER)
			pushLog(tostring(result), C_AMBER)
		end
	end)
end

connectBtn.MouseButton1Click:Connect(doConnect)

local urlEnterConn = urlBox.FocusLost:Connect(function(enterPressed)
	if enterPressed then
		doConnect()
	end
end)

testBtn.MouseButton1Click:Connect(function()
	setStatus("Testing", "Checking SnowPilot bridge...", C_SKY)
	task.spawn(function()
		local ok, result = pollOnce()
		if ok then
			setStatus("Connected", "Bridge responded OK!", C_GREEN)
			pushLog("Connection test passed.", C_GREEN)
		else
			setStatus("Offline", tostring(result), C_RED)
			pushLog("Test failed: " .. tostring(result), C_RED)
		end
	end)
end)

pauseBtn.MouseButton1Click:Connect(function()
	enabled = not enabled
	plugin:SetSetting("enabled", enabled)
	pauseBtn.Text = enabled and "Pause" or "Resume"
	if enabled then
		setStatus("Connecting", "Resuming SnowPilot agent...", C_SKY)
		pushLog("Agent resumed.", C_SKY)
	else
		setStatus("Paused", "Agent paused — click Resume anytime.", C_AMBER)
		pushLog("Agent paused.", C_AMBER)
	end
end)

autoBtn.MouseButton1Click:Connect(function()
	autoConnect = not autoConnect
	plugin:SetSetting("autoConnect", autoConnect)
	autoBtn.Text = autoConnect and "Auto-link: ON" or "Auto-link: OFF"
	autoBtn.TextColor3 = autoConnect and C_SKY or C_DIM
end)

autoUpdBtn.MouseButton1Click:Connect(function()
	autoUpdate = not autoUpdate
	plugin:SetSetting("autoUpdate", autoUpdate)
	autoUpdBtn.Text = autoUpdate and "Auto-upd: ON" or "Auto-upd: OFF"
	autoUpdBtn.TextColor3 = autoUpdate and C_GREEN or C_DIM
	pushLog("Auto-update " .. (autoUpdate and "enabled." or "disabled."), autoUpdate and C_GREEN or C_MUTED)
end)

syncBtn.MouseButton1Click:Connect(function()
	refreshContextUI()
	task.spawn(function()
		local ok = syncContextToServer()
		if not ok then
			pushLog("Could not sync (check connection first).", C_AMBER)
		end
	end)
end)

checkBtn.MouseButton1Click:Connect(function()
	task.spawn(function()
		local summary = tools.playtest_check()
		local isClean = string.find(summary, "0 syntax errors") ~= nil
		pushLog(summary, isClean and C_GREEN or C_RED)
	end)
end)

spawnBtn.MouseButton1Click:Connect(function()
	local ok, err = pcall(function()
		withUndo("Spawn Test Part", function()
			local part = Instance.new("Part")
			part.Name = "SnowPilotTestPart"
			part.Size = Vector3.new(4, 4, 4)
			part.Position = Vector3.new(0, 6, 0)
			part.Color = C_SKY
			part.Material = Enum.Material.Neon
			part.Anchored = true
			part.Parent = workspace
			Selection:Set({ part })
		end)
	end)
	if ok then
		pushLog("Spawned SnowPilotTestPart in Workspace (Ctrl+Z to undo).", C_GREEN)
		refreshContextUI()
	else
		pushLog("Spawn failed: " .. tostring(err), C_RED)
	end
end)

HOST.cleanup = function()
	running = false
	if clickConn then clickConn:Disconnect() end
	if widgetConn then widgetConn:Disconnect() end
	if selConn then selConn:Disconnect() end
	if logConn then logConn:Disconnect() end
	if urlEnterConn then urlEnterConn:Disconnect() end
	if root and root.Parent then root:Destroy() end
end

if not HOST.unloadingBound then
	HOST.unloadingBound = true
	plugin.Unloading:Connect(function()
		if type(HOST.cleanup) == "function" then
			HOST.cleanup()
		end
	end)
end

-- Initial Scan + Background Poll Loop
refreshContextUI()
pushLog("SnowPilot v" .. PLUGIN_VERSION .. " active (" .. string.sub(PLUGIN_HASH, 1, 8) .. ").", C_SKY)

local failures = 0
local syncedOnce = false
task.spawn(function()
	while running do
		if not enabled then
			task.wait(1)
		else
			local ok, result = pollOnce()
			if not running then
				break
			end
			if ok then
				if failures > 0 or not syncedOnce then
					pushLog("Connected to SnowPilot!", C_GREEN)
					syncContextToServer()
					syncedOnce = true
				end
				failures = 0
				setStatus("Connected", "Live link active with SnowPilot.", C_GREEN)
				if type(result) == "table" and result.id then
					handleCommand(result)
				end
			else
				failures += 1
				syncedOnce = false
				local lower = string.lower(tostring(result))
				if string.find(lower, "http requests off") then
					setStatus("HTTP Off", tostring(result), C_RED)
				else
					setStatus("Waiting", tostring(result), C_AMBER)
				end
				if failures == 2 then
					pushLog(tostring(result), C_AMBER)
				end
				task.wait(math.min(failures * 2, 6))
			end
		end
	end
end)
