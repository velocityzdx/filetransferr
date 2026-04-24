/**
 * FileVault — Upload page logic
 * Handles drag-and-drop, file selection, upload with progress, and file gallery.
 */

(function () {
  "use strict";

  // ── DOM refs ──
  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("fileInput");
  const filePreview = document.getElementById("filePreview");
  const previewName = document.getElementById("previewName");
  const previewSize = document.getElementById("previewSize");
  const removeFileBtn = document.getElementById("removeFile");
  const expiryPills = document.getElementById("expiryPills");
  const passwordInput = document.getElementById("passwordInput");
  const uploadBtn = document.getElementById("uploadBtn");
  const progressContainer = document.getElementById("progressContainer");
  const progressFill = document.getElementById("progressFill");
  const progressValue = document.getElementById("progressValue");
  const uploadResult = document.getElementById("uploadResult");
  const resultTitle = document.getElementById("resultTitle");
  const resultLink = document.getElementById("resultLink");
  const resultMeta = document.getElementById("resultMeta");
  const copyBtn = document.getElementById("copyBtn");
  const galleryGrid = document.getElementById("galleryGrid");
  const galleryLoading = document.getElementById("galleryLoading");
  const toast = document.getElementById("toast");

  let selectedFile = null;
  let selectedExpiry = "24h";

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
      return `${days}d ${hours % 24}h left`;
    }
    if (hours > 0) return `${hours}h ${mins}m left`;
    return `${mins}m left`;
  }

  function showToast(message, duration = 2500) {
    toast.textContent = message;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), duration);
  }

  // ── Drag & Drop ──
  dropzone.addEventListener("click", () => fileInput.click());

  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });

  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("dragover");
  });

  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    const files = e.dataTransfer.files;
    if (files.length > 0) setFile(files[0]);
  });

  fileInput.addEventListener("change", () => {
    if (fileInput.files.length > 0) setFile(fileInput.files[0]);
  });

  function setFile(file) {
    if (file.size > 100 * 1024 * 1024) {
      showToast("File too large. Max 100 MB.");
      return;
    }
    selectedFile = file;
    previewName.textContent = file.name;
    previewSize.textContent = formatBytes(file.size);
    filePreview.classList.add("active");
    uploadBtn.disabled = false;
    // Reset previous result
    uploadResult.classList.remove("active");
    progressContainer.classList.remove("active");
  }

  removeFileBtn.addEventListener("click", () => {
    selectedFile = null;
    fileInput.value = "";
    filePreview.classList.remove("active");
    uploadBtn.disabled = true;
  });

  // ── Expiry Pills ──
  expiryPills.addEventListener("click", (e) => {
    const pill = e.target.closest(".pill");
    if (!pill) return;
    expiryPills.querySelectorAll(".pill").forEach((p) => p.classList.remove("active"));
    pill.classList.add("active");
    selectedExpiry = pill.dataset.value;
  });

  // ── Upload ──
  uploadBtn.addEventListener("click", () => {
    if (!selectedFile) return;
    uploadFile(selectedFile);
  });

  function uploadFile(file) {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("expiry", selectedExpiry);
    const password = passwordInput.value.trim();
    if (password) formData.append("password", password);

    // Show progress
    uploadBtn.disabled = true;
    progressContainer.classList.add("active");
    uploadResult.classList.remove("active");
    progressFill.style.width = "0%";
    progressValue.textContent = "0%";

    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable) {
        const pct = Math.round((e.loaded / e.total) * 100);
        progressFill.style.width = pct + "%";
        progressValue.textContent = pct + "%";
      }
    });

    xhr.addEventListener("load", () => {
      progressContainer.classList.remove("active");

      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status === 200 && data.success) {
          showUploadResult(data);
          loadGallery();
        } else {
          showUploadError(data.error || "Upload failed");
        }
      } catch {
        showUploadError("Unexpected server response");
      }
      uploadBtn.disabled = false;
    });

    xhr.addEventListener("error", () => {
      progressContainer.classList.remove("active");
      showUploadError("Network error. Please try again.");
      uploadBtn.disabled = false;
    });

    xhr.open("POST", "/upload");
    xhr.send(formData);
  }

  function showUploadResult(data) {
    uploadResult.classList.remove("error");
    uploadResult.classList.add("active");
    resultTitle.querySelector("span").textContent = "File uploaded successfully!";
    resultLink.value = data.pageUrl;

    const meta = [];
    meta.push(`${formatBytes(data.size)}`);
    meta.push(`Expires ${timeUntil(data.expiresAt)}`);
    if (data.hasPassword) meta.push("🔒 Password protected");
    resultMeta.textContent = meta.join(" · ");

    // Clear form
    selectedFile = null;
    fileInput.value = "";
    filePreview.classList.remove("active");
    passwordInput.value = "";
    uploadBtn.disabled = true;
  }

  function showUploadError(message) {
    uploadResult.classList.add("active", "error");
    resultTitle.querySelector("span").textContent = message;
    resultLink.value = "";
    resultMeta.textContent = "";
  }

  // ── Copy Link ──
  copyBtn.addEventListener("click", () => {
    const link = resultLink.value;
    if (!link) return;
    navigator.clipboard.writeText(link).then(() => {
      showToast("Link copied to clipboard!");
    });
  });

  // ── Gallery ──
  async function loadGallery() {
    galleryLoading.style.display = "flex";

    try {
      const res = await fetch("/files");
      const data = await res.json();

      galleryLoading.style.display = "none";

      if (!data.files || data.files.length === 0) {
        galleryGrid.innerHTML = `
          <div class="gallery__empty">
            <p>No files uploaded yet. Upload your first file above!</p>
          </div>
        `;
        return;
      }

      galleryGrid.innerHTML = data.files
        .map(
          (file) => `
        <a href="/download.html?id=${file.fileId}" class="gallery__item" id="file-${file.fileId}">
          <div class="gallery__item-icon">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m.75 12l3 3m0 0l3-3m-3 3v-6m-1.5-9H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"/>
            </svg>
          </div>
          <div class="gallery__item-info">
            <div class="gallery__item-name">${escapeHtml(file.filename)}</div>
            <div class="gallery__item-meta">
              <span>${formatBytes(file.size)}</span>
              <span>${timeUntil(file.expiresAt)}</span>
              ${file.hasPassword ? '<span class="gallery__item-badge badge--locked">🔒 Locked</span>' : ""}
            </div>
          </div>
          <svg class="gallery__item-arrow" xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5"/>
          </svg>
        </a>
      `
        )
        .join("");
    } catch (err) {
      galleryLoading.style.display = "none";
      galleryGrid.innerHTML = `
        <div class="gallery__empty">
          <p>Could not load files.</p>
        </div>
      `;
    }
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  // ── Init ──
  loadGallery();
})();
