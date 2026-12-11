import mongoose from "mongoose";

const knowledgeDocumentSchema = new mongoose.Schema(
  {
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      required: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    fileName: { type: String, required: true, trim: true, maxlength: 255 },
    sizeBytes: { type: Number, required: true, min: 1 },
    pageCount: { type: Number, required: true, min: 1 },
    chunkCount: { type: Number, required: true, min: 1 },
    hasPdf: { type: Boolean, default: false },
    pdfData: { type: Buffer, select: false },
  },
  { timestamps: true },
);

knowledgeDocumentSchema.index({ teamId: 1, createdAt: -1 });

export default mongoose.model("KnowledgeDocument", knowledgeDocumentSchema);
