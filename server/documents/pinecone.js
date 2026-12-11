import { Pinecone } from "@pinecone-database/pinecone";
import { getTenantNamespace } from "./tenant.js";

export const DOCUMENT_EMBEDDING_DIMENSION = 3_072;

export function isDocumentSearchConfigured() {
  const apiKey = process.env.PINECONE_API_KEY?.trim();
  const indexName = process.env.PINECONE_INDEX?.trim();
  return Boolean(
    apiKey &&
      !/(your_|replace_me|placeholder)/i.test(apiKey) &&
      indexName &&
      !/(your_|replace_me|placeholder)/i.test(indexName),
  );
}

export function getTenantPineconeIndex(teamId) {
  const client = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
  return client.index({
    name: process.env.PINECONE_INDEX.trim(),
    namespace: getTenantNamespace(teamId),
  });
}

export async function embedTexts(ai, texts, taskType) {
  const embeddings = [];
  const batchSize = 20;

  for (let start = 0; start < texts.length; start += batchSize) {
    const batch = texts.slice(start, start + batchSize);
    const result = await ai.models.embedContent({
      model: "gemini-embedding-001",
      contents: batch,
      config: {
        taskType,
        outputDimensionality: DOCUMENT_EMBEDDING_DIMENSION,
      },
    });
    const values = result.embeddings?.map((embedding) => embedding.values);
    if (
      !values ||
      values.length !== batch.length ||
      values.some((vector) =>
        !vector ||
        vector.length !== DOCUMENT_EMBEDDING_DIMENSION ||
        vector.some((value) => !Number.isFinite(value)),
      )
    ) {
      throw new Error("Gemini returned invalid document embeddings.");
    }
    embeddings.push(...values);
  }

  return embeddings;
}
