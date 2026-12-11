import { v2 as cloudinary } from "cloudinary";
import { validateUpload } from "../validation.js";

if (
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export async function uploadFile(request, response, next) {
  const validationError = validateUpload(request.file);
  if (validationError) {
    return response.status(400).json({ error: validationError });
  }

  if (
    !process.env.CLOUDINARY_CLOUD_NAME ||
    !process.env.CLOUDINARY_API_KEY ||
    !process.env.CLOUDINARY_API_SECRET
  ) {
    return response.status(503).json({
      error: "Cloudinary is not configured on the server.",
    });
  }

  try {
    const uploaded = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: "pulseworks/tasks",
          resource_type: "image",
          allowed_formats: ["jpg", "jpeg", "png"],
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        },
      );
      stream.end(request.file.buffer);
    });

    return response.status(201).json({
      upload: {
        url: uploaded.secure_url,
        publicId: uploaded.public_id,
        format: uploaded.format,
        bytes: uploaded.bytes,
        originalName: request.file.originalname,
      },
    });
  } catch (error) {
    return next(error);
  }
}
