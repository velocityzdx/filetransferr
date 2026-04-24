/**
 * GET /files
 * Lists all file metadata from KV (non-expired).
 */
export async function onRequestGet(context) {
  const { env } = context;

  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json",
  };

  try {
    // List all keys with prefix "file:"
    const listResult = await env.FILE_META.list({ prefix: "file:" });

    const files = [];
    for (const key of listResult.keys) {
      const raw = await env.FILE_META.get(key.name);
      if (raw) {
        const metadata = JSON.parse(raw);
        // Double-check expiry
        if (new Date(metadata.expiresAt) > new Date()) {
          files.push({
            fileId: metadata.fileId,
            filename: metadata.filename,
            size: metadata.size,
            expiresAt: metadata.expiresAt,
            uploadedAt: metadata.uploadedAt,
            hasPassword: !!metadata.password,
          });
        }
      }
    }

    // Sort by upload date, newest first
    files.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));

    return new Response(JSON.stringify({ files }), {
      status: 200,
      headers: corsHeaders,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "Failed to list files", details: err.message }),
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
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
