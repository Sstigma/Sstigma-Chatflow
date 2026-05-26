const express = require("express");
const multer = require("multer");
const cloudinary = require("cloudinary").v2;
const { authenticate } = require("../middleware/auth");

const router = express.Router();

// Configure Cloudinary from environment variables
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Store file in memory so we can stream it directly to Cloudinary
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max
  fileFilter: (req, file, cb) => {
    const allowed = [
      "image/jpeg",
      "image/png",
      "image/gif",
      "image/webp",
      "video/mp4",
      "video/quicktime",
      "video/webm",
      "application/pdf",
      "text/plain",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    allowed.includes(file.mimetype)
      ? cb(null, true)
      : cb(new Error(`File type ${file.mimetype} is not allowed`));
  },
});

// Helper: upload a buffer to Cloudinary using a stream
function uploadToCloudinary(buffer, options) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
    stream.end(buffer);
  });
}

router.post("/", authenticate, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "No file provided" });

    const { roomId } = req.body;
    if (!roomId) return res.status(400).json({ error: "roomId is required" });

    const file = req.file;

    // Determine resource type for Cloudinary
    // Images and videos have dedicated types; everything else is 'raw'
    let resourceType = "raw";
    let mediaType = "file";
    if (file.mimetype.startsWith("image/")) {
      resourceType = "image";
      mediaType = "image";
    } else if (file.mimetype.startsWith("video/")) {
      resourceType = "video";
      mediaType = "video";
    }

    // Upload to Cloudinary — files are organised under chatflow/<roomId>/
    const result = await uploadToCloudinary(file.buffer, {
      folder: `chatflow/${roomId}`,
      resource_type: resourceType,
      // Keep the original filename so it's recognisable in the Cloudinary dashboard
      public_id: `${Date.now()}_${file.originalname.replace(/\.[^/.]+$/, "")}`,
      // Auto-quality and format for images (saves bandwidth for free-tier quota)
      ...(resourceType === "image" && {
        quality: "auto",
        fetch_format: "auto",
      }),
    });

    res.json({
      url: result.secure_url, // always HTTPS
      mediaType,
      filename: file.originalname,
      size: file.size,
      mimeType: file.mimetype,
    });
  } catch (err) {
    console.error("Upload error:", err);
    res.status(500).json({ error: err.message || "Upload failed" });
  }
});

module.exports = router;
