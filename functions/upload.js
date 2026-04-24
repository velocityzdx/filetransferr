import { hashPassword } from "./_shared/crypto.js";

/**
 * POST /upload
 * Accepts multipart FormData: file (blob), expiry (1h|24h|7d), password (optional)
 * Stores file in R2, metadata in KV, returns download link.
 */
export async function onRequestPost(context) {
  const { request, env } = context;

  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json",
  };

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const expiry = formData.get("expiry") || "24h";
    const password = formData.get("password") || null;

    if (!file || !file.name) {
      return new Response(
        JSON.stringify({ error: "No file provided" }),
        { status: 400, headers: corsHeaders }
      );
    }

    // Generate unique file ID
    const fileId = crypto.randomUUID();

    // Calculate expiry
    const expiryMs = {
      "1h": 60 * 60 * 1000,
      "24h": 24 * 60 * 60 * 1000,
      "7d": 7 * 24 * 60 * 60 * 1000,
    };
    const ttlMs = expiryMs[expiry] || expiryMs["24h"];
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();

    // Hash password if provided
    let passwordHash = null;
    if (password && password.trim() !== "") {
      passwordHash = await hashPassword(password.trim());
    }

    // Store file in R2
    const r2Key = `files/${fileId}/${file.name}`;
    await env.FILE_STORE.put(r2Key, file.stream(), {
      httpMetadata: {
        contentType: file.type || "application/octet-stream",
      },
      customMetadata: {
        originalName: file.name,
        fileId: fileId,
      },
    });

    // Build metadata
    const metadata = {
      fileId,
      filename: file.name,
      size: file.size,
      contentType: file.type || "application/octet-stream",
      expiresAt,
      password: passwordHash,
      uploadedAt: new Date().toISOString(),
      r2Key,
    };

    // Store metadata in KV with TTL
    const ttlSeconds = Math.ceil(ttlMs / 1000);
    await env.FILE_META.put(`file:${fileId}`, JSON.stringify(metadata), {
      expirationTtl: ttlSeconds,
    });

    // Build download URL
    const url = new URL(request.url);
    const downloadUrl = `${url.origin}/download/${fileId}`;
    const pageUrl = `${url.origin}/download.html?id=${fileId}`;

    return new Response(
      JSON.stringify({
        success: true,
        fileId,
        filename: file.name,
        size: file.size,
        expiresAt,
        downloadUrl,
        pageUrl,
        hasPassword: !!passwordHash,
      }),
      { status: 200, headers: corsHeaders }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "Upload failed", details: err.message }),
      { status: 500, headers: corsHeaders }
    );
  }
}

// Handle CORS preflight
export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
