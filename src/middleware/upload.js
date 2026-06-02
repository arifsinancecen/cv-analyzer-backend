const multer = require("multer");

const MAX_FILE_SIZE_MB = 5;

const upload = multer({
  storage: multer.memoryStorage(), // keep file in RAM, never touch disk
  limits: {
    fileSize: MAX_FILE_SIZE_MB * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== "application/pdf") {
      return cb(
        Object.assign(new Error("Only PDF files are accepted"), {
          code: "INVALID_FILE_TYPE",
        })
      );
    }
    cb(null, true);
  },
});

module.exports = upload;