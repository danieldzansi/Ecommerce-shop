import multer from 'multer'

// Files are kept in memory and streamed straight to the Railway bucket,
// so nothing is written to the (ephemeral) container disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB per image
  fileFilter: (req, file, callback) => {
    if (file.mimetype.startsWith('image/')) return callback(null, true)
    callback(new Error(`Only image uploads are allowed (got ${file.mimetype})`))
  },
})

export default upload
