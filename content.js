function addButton() {
    if (document.getElementById('inboxpilot-btn')) return; // al toegevoegd
    const btn = document.createElement('button');
    btn.id = 'inboxpilot-btn';
    btn.textContent = 'AI Action';
    btn.style.position = 'fixed';
    btn.style.bottom = '20px';
    btn.style.right = '20px';
    btn.style.zIndex = '1000';
    document.body.appendChild(btn);

    btn.addEventListener('click', () => {
        chrome.runtime.sendMessage({ action: 'listEmails' }, (response) => {
            if (chrome.runtime.lastError) console.error(chrome.runtime.lastError.message);
            else console.log('Response:', response);
        });
    });
}

// Observe DOM changes
const observer = new MutationObserver(() => addButton());
observer.observe(document.body, { childList: true, subtree: true });

// Voeg button direct toe
addButton();
