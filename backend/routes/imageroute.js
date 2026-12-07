import express from "express";
import { getImageSignedUrl, PRESIGN_SECONDS } from "../config/storage.js";

// Railway buckets are private, so images are served through the API:
// GET /api/images/<key> redirects to a short-lived presigned bucket URL.
// The bytes go straight from the bucket to the browser, not through this service.
const imageRouter = express.Router();

imageRouter.get("/*key", async (req, res) => {
  const key = Array.isArray(req.params.key) ? req.params.key.join("/") : req.params.key;

  if (!key || key.includes("..")) {
    return res.status(400).json({ success: false, message: "Invalid image key" });
  }

  try {
    const signedUrl = await getImageSignedUrl(key);
    // Let browsers/CDNs reuse the redirect for a while, but not past the link's expiry.
    res.set("Cache-Control", `public, max-age=${PRESIGN_SECONDS - 300}`);
    res.redirect(302, signedUrl);
  } catch (error) {
    console.error("Image lookup failed:", error);
    res.status(500).json({ success: false, message: "Could not load image" });
  }
});

export default imageRouter;
