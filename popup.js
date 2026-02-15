// popup.js - aangepast voor de tabbed popup.html
document.addEventListener("DOMContentLoaded", async () => {
  // --- haal enkel de elementen op die in de nieuwe HTML bestaan ---
  const connectBtn = document.getElementById('connectAccount');
  const label20Btn = document.getElementById('labelLast20Btn');
  const toggleLabel = document.getElementById('autoLabelToggle');
  const statusLabel = document.getElementById('autoLabelStatus');
  const toggleArchive = document.getElementById('autoArchiveToggle');
  const statusArchive = document.getElementById('autoArchiveStatus');
  const output = document.getElementById('output');

  function log(msg) {
    console.log(msg);
    if (output) output.textContent += msg + "\n";
  }

  // basis check — als belangrijke elementen missen, geef duidelijke foutmelding (maar niet afkappen)
  if (!connectBtn || !label20Btn || !toggleLabel || !statusLabel || !toggleArchive || !statusArchive || !output) {
    console.error("Popup elementen niet gevonden. Controleer je popup.html (IDs moeten overeenkomen).");
    // laat de functie verder lopen, maar stop als cruciale knoppen ontbreken
  }

  // --- init: haal opgeslagen toggles op uit storage ---
  try {
    const store = await chrome.storage.local.get(["autoLabelEnabled", "autoArchiveEnabled"]);
    toggleLabel.checked = !!store.autoLabelEnabled;
    statusLabel.textContent = toggleLabel.checked ? "Auto-label aan" : "Auto-label uit";

    toggleArchive.checked = !!store.autoArchiveEnabled;
    statusArchive.textContent = toggleArchive.checked ? "Auto-archive aan" : "Auto-archive uit";
  } catch (err) {
    console.warn("Fout bij ophalen storage:", err);
  }

  // --- Event listeners ---

  // Google account koppelen
  if (connectBtn) {
    connectBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ action: "connectAccount" }, (res) => {
        if (chrome.runtime.lastError) return log("Runtime error: " + chrome.runtime.lastError.message);
        if (res?.error) return log("Error: " + res.error);
        log(res?.result || "Account gekoppeld");
      });
    });
  }

  // Label laatste 20 mails
  if (label20Btn) {
    label20Btn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ action: "labelLast20" }, (res) => {
        if (chrome.runtime.lastError) return statusLabel.textContent = "Runtime error: " + chrome.runtime.lastError.message;
        statusLabel.textContent = res?.result || res?.error || "Klaar";
        if (res?.result) log(res.result);
      });
    });
  }

  // Toggle auto-label
  if (toggleLabel) {
    toggleLabel.addEventListener('change', () => {
      const enabled = !!toggleLabel.checked;
      chrome.runtime.sendMessage({ action: "toggleAutoLabel", enabled }, (res) => {
        if (chrome.runtime.lastError) {
          statusLabel.textContent = "Runtime error: " + chrome.runtime.lastError.message;
          return;
        }
        statusLabel.textContent = enabled ? "Auto-label aan" : "Auto-label uit";
        // reflect response text if present
        if (res?.result) log(res.result);
      });
    });
  }

  // Toggle auto-archive
  if (toggleArchive) {
    toggleArchive.addEventListener('change', () => {
      const enabled = !!toggleArchive.checked;
      chrome.runtime.sendMessage({ action: "toggleAutoArchive", enabled }, (res) => {
        if (chrome.runtime.lastError) {
          statusArchive.textContent = "Runtime error: " + chrome.runtime.lastError.message;
          return;
        }
        statusArchive.textContent = enabled ? "Auto-archive aan" : "Auto-archive uit";
        if (res?.result) log(res.result);
      });
    });
  }

});
