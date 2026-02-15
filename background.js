let autoArchiveEnabled = false;
let autoLabelEnabled = false;

/* ---------------------------- AUTHENTICATION ---------------------------- */

async function getGmailToken(interactive = true) {
    return new Promise((resolve, reject) => {
        chrome.identity.getAuthToken({ interactive }, (token) => {
            if (chrome.runtime.lastError || !token) {
                reject(chrome.runtime.lastError || new Error("Geen token ontvangen"));
            } else {
                resolve(token);
            }
        });
    });
}

async function ensureAuth() {
    try {
        return await getGmailToken(false);
    } catch {
        return await getGmailToken(true);
    }
}

/* -------------------------- HARD CODED LOGICA --------------------------- */

function classifyHardcoded(subject, snippet, from) {
    const content = (subject + " " + snippet).toLowerCase();
    from = from?.toLowerCase() || "";

    if (content.includes("factuur") || content.includes("invoice")) return "Finance";
    if (content.includes("bestelling") || from.includes("@bol.com")) return "Orders";
    if (content.includes("newsletter") || content.includes("nieuwsbrief")) return "Newsletter";
    if (content.includes("viagra") || content.includes("casino")) return "Spam";
    if (content.includes("meeting") || from.includes("@company.com")) return "Work";
    if (from.includes("@gmail.com")) return "Personal";

    return "Uncategorized";
}

/* ------------------------ LABEL CREATION & APPLY ------------------------ */

async function applyLabel(messageId, labelName) {
    const token = await ensureAuth();

    const res = await fetch(
        "https://gmail.googleapis.com/gmail/v1/users/me/labels",
        { headers: { Authorization: `Bearer ${token}` } }
    );
    const labels = await res.json();

    let label = labels.labels.find(l => l.name === labelName);

    if (!label) {
        const createRes = await fetch(
            "https://gmail.googleapis.com/gmail/v1/users/me/labels",
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name: labelName,
                    labelListVisibility: "labelShow",
                    messageListVisibility: "show"
                })
            }
        );
        label = await createRes.json();
    }

    await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}/modify`,
        {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ addLabelIds: [label.id] })
        }
    );

    return labelName;
}

/* ----------------------- LABEL LAST 20 EMAILS ----------------------- */

async function labelLast20Emails() {
    const token = await ensureAuth();

    const res = await fetch(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=20&labelIds=INBOX",
        { headers: { Authorization: `Bearer ${token}` } }
    );
    const data = await res.json();
    if (!data.messages) return "Geen mails gevonden.";

    let results = [];

    for (const msg of data.messages) {
        const msgRes = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=full`,
            { headers: { Authorization: `Bearer ${token}` } }
        );
        const message = await msgRes.json();

        const headers = message.payload.headers;
        const subject = headers.find(h => h.name === "Subject")?.value || "";
        const from = headers.find(h => h.name === "From")?.value || "";
        const snippet = message.snippet || "";

        const label = classifyHardcoded(subject, snippet, from);
        await applyLabel(msg.id, label);

        results.push(`${msg.id} → ${label}`);
    }

    return results.join("\n");
}

/* ----------------------------- MESSAGE ROUTER ---------------------------- */

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    (async () => {
        try {
            if (request.action === "connectAccount") {
                await ensureAuth();
                sendResponse({ result: "Google-account gekoppeld!" });

            } else if (request.action === "labelLast20") {
                const result = await labelLast20Emails();
                sendResponse({ result });

            } else if (request.action === "toggleAutoLabel") {
                autoLabelEnabled = request.enabled;
                await chrome.storage.local.set({ autoLabelEnabled });
                sendResponse({ result: `Auto-label is nu ${autoLabelEnabled ? "aan" : "uit"}` });

            } else if (request.action === "toggleAutoArchive") {
                autoArchiveEnabled = request.enabled;
                await chrome.storage.local.set({ autoArchiveEnabled });
                sendResponse({ result: `Auto-archive is nu ${autoArchiveEnabled ? "aan" : "uit"}` });

            } else {
                sendResponse({ error: "Onbekende actie" });
            }

        } catch (err) {
            sendResponse({ error: err.message });
        }
    })();

    return true;
});

/* ---------------------------- AUTO LABEL ALARM ---------------------------- */

chrome.alarms.create("autoLabel", { periodInMinutes: 1 });

chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name !== "autoLabel") return;

    const data = await chrome.storage.local.get("autoLabelEnabled");
    if (!data.autoLabelEnabled) return;

    try {
        const token = await ensureAuth();
        const res = await fetch(
            "https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=5&labelIds=INBOX",
            { headers: { Authorization: `Bearer ${token}` } }
        );
        const emails = await res.json();
        if (!emails.messages) return;

        for (const msg of emails.messages) {
            const msgRes = await fetch(
                `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=full`,
                { headers: { Authorization: `Bearer ${token}` } }
            );
            const message = await msgRes.json();

            const headers = message.payload.headers;
            const subject = headers.find(h => h.name === "Subject")?.value || "";
            const from = headers.find(h => h.name === "From")?.value || "";
            const snippet = message.snippet || "";

            const label = classifyHardcoded(subject, snippet, from);
            await applyLabel(msg.id, label);
        }
    } catch (err) {
        console.error("Fout bij auto-label:", err.message);
    }
});

/* ------------------------------ INIT ON LOAD ------------------------------ */

async function initAutoStates() {
    const store = await chrome.storage.local.get(["autoLabelEnabled", "autoArchiveEnabled"]);
    autoLabelEnabled = store.autoLabelEnabled || false;
    autoArchiveEnabled = store.autoArchiveEnabled || false;
}

chrome.runtime.onStartup.addListener(initAutoStates);
chrome.runtime.onInstalled.addListener(initAutoStates);
