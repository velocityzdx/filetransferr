/**
 * FileVault — Download page logic
 * Fetches file metadata, handles password input, triggers download.
 */

(function () {
  "use strict";

  const loadingState = document.getElementById("loadingState");
  const fileInfoSection = document.getElementById("fileInfoSection");
  const errorState = document.getElementById("errorState");
  const errorTitle = document.getElementById("errorTitle");
  const errorDesc = document.getElementById("errorDesc");

  const dlFileName = document.getElementById("dlFileName");
  const dlFileSize = document.getElementById("dlFileSize");
  const dlExpiry = document.getElementById("dlExpiry");

  const passwordSection = document.getElementById("passwordSection");
  const dlPasswordInput = document.getElementById("dlPasswordInput");
  const passwordError = document.getElementById("passwordError");
  const downloadBtn = document.getElementById("downloadBtn");

  // ── Get file ID from URL ──
  const params = new URLSearchParams(window.location.search);
  const fileId = params.get("id");

  if (!fileId) {
    showError("Invalid Link", "No file ID was provided in the URL.");
    return;
  }

  // ── Utilities ──
  function formatBytes(bytes) {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  }

  function timeUntil(isoDate) {
    const diff = new Date(isoDate) - new Date();
    if (diff <= 0) return "Expired";
    const hours = Math.floor(diff / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    if (hours >= 24) {
      const days = Math.floor(hours / 24);
      return `Expires in ${days}d ${hours % 24}h`;
    }
    if (hours > 0) return `Expires in ${hours}h ${mins}m`;
    return `Expires in ${mins}m`;
  }

  function showError(title, desc) {
    loadingState.style.display = "none";
    fileInfoSection.style.display = "none";
    errorState.style.display = "block";
    errorTitle.textContent = title;
    errorDesc.textContent = desc;
  }

  // ── Fetch file metadata ──
  async function loadFileInfo() {
    try {
      const res = await fetch(`/download/${fileId}?meta=true`);
      const data = await res.json();

      if (res.status === 410) {
        showError("File Expired", "This file has expired and is no longer available.");
        return;
      }

      if (res.status === 404 || !data.fileId) {
        showError("File Not Found", "This file may have been deleted or never existed.");
        return;
      }

      // Show file info
      loadingState.style.display = "none";
      fileInfoSection.style.display = "block";

      dlFileName.textContent = data.filename;
      dlFileSize.textContent = formatBytes(data.size);
      dlExpiry.textContent = timeUntil(data.expiresAt);

      // Show password section if needed
      if (data.hasPassword) {
        passwordSection.style.display = "flex";
      }
    } catch (err) {
      showError("Connection Error", "Could not reach the server. Please try again.");
    }
  }

  // ── Download ──
  downloadBtn.addEventListener("click", async () => {
    const password = dlPasswordInput ? dlPasswordInput.value.trim() : "";
    passwordError.style.display = "none";

    // Build download URL
    let url = `/download/${fileId}`;
    if (password) {
      url += `?password=${encodeURIComponent(password)}`;
    }

    downloadBtn.disabled = true;
    downloadBtn.innerHTML = `
      <div class="spinner" style="width:18px;height:18px;border-width:2px;"></div>
      Downloading...
    `;

    try {
      const res = await fetch(url);

      if (res.status === 401) {
        passwordError.style.display = "block";
        passwordError.textContent = "Password required.";
        resetBtn();
        return;
      }

      if (res.status === 403) {
        passwordError.style.display = "block";
        passwordError.textContent = "Incorrect password. Try again.";
        resetBtn();
        return;
      }

      if (res.status === 410) {
        showError("File Expired", "This file has expired and is no longer available.");
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        showError("Download Failed", errData.error || "An unexpected error occurred.");
        return;
      }

      // Trigger browser download
      const blob = await res.blob();
      const contentDisposition = res.headers.get("Content-Disposition");
      let filename = "download";
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?(.+?)"?$/);
        if (match) filename = match[1];
      }

      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(a.href);

      resetBtn();
      downloadBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
        </svg>
        Downloaded!
      `;

      setTimeout(resetBtn, 3000);
    } catch (err) {
      showError("Network Error", "Could not download the file. Please try again.");
    }
  });

  function resetBtn() {
    downloadBtn.disabled = false;
    downloadBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"/>
      </svg>
      Download File
    `;
  }

  // ── Init ──
  loadFileInfo();
})();
