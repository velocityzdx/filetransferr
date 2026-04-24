import { verifyPassword } from "../_shared/crypto.js";

/**
 * GET /download/:fileId
 * Checks KV metadata, validates expiry + password, streams file from R2.
 *
 * Query params:
 *   ?password=xxx  — for password-protected files
 *   ?meta=true     — return metadata only (no file download)
 */
export async function onRequestGet(context) {
  const { env, params } = context;
  const fileId = params.fileId;
  const url = new URL(context.request.url);
  const metaOnly = url.searchParams.get("meta") === "true";
  const passwordInput = url.searchParams.get("password") || null;

  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json",
  };

  try {
    // Lookup metadata
    const raw = await env.FILE_META.get(`file:${fileId}`);
    if (!raw) {
      return new Response(
        JSON.stringify({ error: "File not found or expired" }),
        { status: 410, headers: corsHeaders }
      );
    }

    const metadata = JSON.parse(raw);

    // Check expiry (belt-and-suspenders with KV TTL)
    if (new Date(metadata.expiresAt) < new Date()) {
      // Clean up KV (R2 cleanup could be a scheduled worker)
      await env.FILE_META.delete(`file:${fileId}`);
      return new Response(
        JSON.stringify({ error: "File has expired" }),
        { status: 410, headers: corsHeaders }
      );
    }

    // If metadata-only request, return info (hide password hash)
    if (metaOnly) {
      return new Response(
        JSON.stringify({
          fileId: metadata.fileId,
          filename: metadata.filename,
          size: metadata.size,
          expiresAt: metadata.expiresAt,
          uploadedAt: metadata.uploadedAt,
          hasPassword: !!metadata.password,
        }),
        { status: 200, headers: corsHeaders }
      );
    }

    // Verify password if required
    if (metadata.password) {
      if (!passwordInput) {
        return new Response(
          JSON.stringify({
            error: "Password required",
            hasPassword: true,
            fileId: metadata.fileId,
            filename: metadata.filename,
            size: metadata.size,
          }),
          { status: 401, headers: corsHeaders }
        );
      }
      const valid = await verifyPassword(passwordInput, metadata.password);
      if (!valid) {
        return new Response(
          JSON.stringify({ error: "Invalid password" }),
          { status: 403, headers: corsHeaders }
        );
      }
    }

    // Fetch file from R2
    const r2Object = await env.FILE_STORE.get(metadata.r2Key);
    if (!r2Object) {
      return new Response(
        JSON.stringify({ error: "File data not found in storage" }),
        { status: 404, headers: corsHeaders }
      );
    }

    // Stream file back
    const headers = new Headers();
    headers.set("Content-Type", metadata.contentType || "application/octet-stream");
    headers.set("Content-Disposition", `attachment; filename="${metadata.filename}"`);
    headers.set("Content-Length", metadata.size.toString());
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("Cache-Control", "no-store");

    return new Response(r2Object.body, { status: 200, headers });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "Download failed", details: err.message }),
      { status: 500, headers: corsHeaders }
    );
  }
}

// Handle CORS preflight
export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
}
