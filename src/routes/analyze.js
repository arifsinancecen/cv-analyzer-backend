const express = require("express");
const pdfParse = require("pdf-parse");
const upload = require("../middleware/upload");
const { analyzeCV } = require("../services/openai");

const router = express.Router();

const MIN_TEXT_LENGTH = 100; // chars — catches blank/scanned PDFs early

router.post(
  "/",
  upload.single("cv"), // field name the mobile app must use
  async (req, res) => {
    // ── 1. File presence check ──────────────────────────────────────────────
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: "No file uploaded. Send a PDF as form-data field 'cv'.",
      });
    }

    // ── 2. Extract text from PDF buffer ─────────────────────────────────────
    let cvText;
    try {
      const parsed = await pdfParse(req.file.buffer);
      cvText = parsed.text?.trim() ?? "";
    } catch (err) {
      console.error("[pdf-parse error]", err.message);
      return res.status(422).json({
        success: false,
        error: "Could not read the PDF. Make sure it is not password-protected.",
      });
    }

    if (cvText.length < MIN_TEXT_LENGTH) {
      return res.status(422).json({
        success: false,
        error:
          "The PDF appears to be scanned or image-based. Please upload a text-based PDF.",
      });
    }

    // ── 3. Analyse with OpenAI ───────────────────────────────────────────────
    let analysis;
    try {
      analysis = await analyzeCV(cvText);
    } catch (err) {
      console.error("[openai error]", err.message);

      // Surface quota / auth errors clearly in dev; keep vague in prod
      const isOpenAIAuthError =
        err.status === 401 || err.status === 429;

      return res.status(502).json({
        success: false,
        error: isOpenAIAuthError
          ? "AI service error. Check your API key or quota."
          : "AI analysis failed. Please try again.",
      });
    }

    // ── 4. Return result ─────────────────────────────────────────────────────
    return res.json({ success: true, analysis });
  }
);

// ── Multer error handler (file size / wrong type) ─────────────────────────────
router.use((err, _req, res, _next) => {
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      success: false,
      error: "File too large. Maximum size is 5 MB.",
    });
  }
  if (err.code === "INVALID_FILE_TYPE") {
    return res.status(400).json({
      success: false,
      error: "Only PDF files are accepted.",
    });
  }
  // Unknown multer or route error — re-throw to global handler
  throw err;
});

module.exports = router;