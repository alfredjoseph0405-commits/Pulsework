import { useCallback, useEffect, useState } from "react";
import { documentApi } from "../lib/api.js";
import { Button, Card, Input, Label } from "./ui.jsx";

const maxPdfSize = 10 * 1024 * 1024;

function formatUploadDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Uploaded recently";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatFileSize(value) {
  return value < 1024 * 1024
    ? `${Math.max(1, Math.round(value / 1024))} KB`
    : `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DocumentWorkspace() {
  const [documents, setDocuments] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [question, setQuestion] = useState("");
  const [answerResult, setAnswerResult] = useState(null);
  const [pdfPreview, setPdfPreview] = useState(null);
  const [openingDocumentId, setOpeningDocumentId] = useState(null);
  const [loadingDocuments, setLoadingDocuments] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [asking, setAsking] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [questionError, setQuestionError] = useState("");
  const [viewerError, setViewerError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const objectUrl = pdfPreview?.url;
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [pdfPreview?.url]);

  const loadDocuments = useCallback(async () => {
    try {
      const result = await documentApi.list();
      setDocuments(result.documents);
    } catch (error) {
      setUploadError(error.message);
    } finally {
      setLoadingDocuments(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  async function handleUpload(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setUploadError("");
    setNotice("");
    setAnswerResult(null);

    if (!selectedFile) {
      setUploadError("Choose a PDF document to upload.");
      return;
    }
    if (!selectedFile.name.toLowerCase().endsWith(".pdf")) {
      setUploadError("Only PDF documents are supported.");
      return;
    }
    if (selectedFile.size > maxPdfSize) {
      setUploadError("PDF documents must be 10 MB or smaller.");
      return;
    }

    setUploading(true);
    try {
      const result = await documentApi.upload(selectedFile);
      setDocuments((current) => [result.document, ...current]);
      setNotice(`${result.document.fileName} was added to your team's document library.`);
      setSelectedFile(null);
      form.reset();
    } catch (error) {
      setUploadError(error.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleAsk(event) {
    event.preventDefault();
    setQuestionError("");
    setAnswerResult(null);
    if (!question.trim()) {
      setQuestionError("Enter a question about your team's documents.");
      return;
    }

    setAsking(true);
    try {
      const result = await documentApi.ask(question);
      setAnswerResult(result);
    } catch (error) {
      setQuestionError(error.message);
    } finally {
      setAsking(false);
    }
  }

  async function handleViewDocument(document) {
    setViewerError("");
    setOpeningDocumentId(document._id);
    try {
      const url = await documentApi.view(document._id);
      setPdfPreview({ fileName: document.fileName, url });
    } catch (error) {
      setViewerError(error.message);
    } finally {
      setOpeningDocumentId(null);
    }
  }

  return (
    <Card className="document-workspace" id="documents">
      <div className="card-heading">
        <div>
          <p className="section-kicker">TEAM KNOWLEDGE</p>
          <h2>Documents and answers</h2>
        </div>
        <span className="task-count">{documents.length} PDFs</span>
      </div>
      <p className="document-workspace__intro">
        Upload a PDF and ask questions grounded in your team’s documents.
        Extracted text is sent to Gemini to create embeddings and answers;
        text and vectors are stored in Pinecone under your team. Original PDFs
        are stored in MongoDB for authenticated in-app viewing.
      </p>

      <div className="document-workspace__grid">
        <div className="document-workspace__column">
          <form className="document-upload-form" onSubmit={handleUpload}>
            <Label htmlFor="knowledge-pdf">Add a PDF</Label>
            <Input
              id="knowledge-pdf"
              type="file"
              accept="application/pdf,.pdf"
              disabled={uploading || asking}
              onChange={(event) => {
                setSelectedFile(event.target.files?.[0] ?? null);
                setUploadError("");
                setNotice("");
              }}
            />
            <p className="image-upload-help">
              Max 10 MB. Text is extracted, embedded, and indexed for your team.
            </p>
            {uploadError && <span className="field-error" role="alert">{uploadError}</span>}
            {notice && <span className="upload-success" role="status">{notice}</span>}
            <Button type="submit" disabled={uploading || asking || !selectedFile}>
              {uploading ? "Indexing PDF..." : "Upload PDF"}
            </Button>
          </form>

          <div className="document-library">
            <h3>Your team’s documents</h3>
            {loadingDocuments ? (
              <p className="document-workspace__muted">Loading documents…</p>
            ) : documents.length === 0 ? (
              <p className="document-workspace__muted">No PDFs have been uploaded yet.</p>
            ) : (
              <ul>
                {documents.map((document) => (
                  <li key={document._id}>
                    <div className="document-library__header">
                      <span className="document-library__name">{document.fileName}</span>
                      {document.hasPdf ? (
                        <Button
                          type="button"
                          disabled={openingDocumentId !== null}
                          onClick={() => handleViewDocument(document)}
                        >
                          {openingDocumentId === document._id ? "Opening..." : "View PDF"}
                        </Button>
                      ) : (
                        <span className="document-workspace__muted">Re-upload to view</span>
                      )}
                    </div>
                    <span className="document-library__detail">
                      {document.pageCount} {document.pageCount === 1 ? "page" : "pages"}
                      {" · "}{formatFileSize(document.sizeBytes)}
                      {" · "}{formatUploadDate(document.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {viewerError && <span className="field-error" role="alert">{viewerError}</span>}
          </div>
        </div>

        <div className="document-workspace__column">
          <form className="document-question-form" onSubmit={handleAsk}>
            <Label htmlFor="document-question">Ask your documents</Label>
            <textarea
              id="document-question"
              className="form-control form-control--textarea"
              placeholder="What are the key deadlines in the project plan?"
              maxLength={2_000}
              value={question}
              onChange={(event) => {
                setQuestion(event.target.value);
                setQuestionError("");
              }}
              disabled={asking || uploading || documents.length === 0}
            />
            {questionError && <span className="field-error" role="alert">{questionError}</span>}
            <Button
              type="submit"
              disabled={asking || uploading || documents.length === 0}
            >
              {asking ? "Searching documents..." : "Ask question"}
            </Button>
          </form>

          {answerResult && (
            <section className="document-answer" aria-live="polite">
              <h3>Answer</h3>
              <p className="document-answer__text">{answerResult.answer}</p>
              {answerResult.sources.length > 0 && (
                <div className="document-answer__sources">
                  <h4>Sources</h4>
                  <ul>
                    {answerResult.sources.map((source) => (
                      <li key={`${source.documentId}-${source.pageNumber}`}>
                        [{source.citation}] {source.fileName}, page {source.pageNumber}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {pdfPreview && (
        <section className="document-pdf-viewer" aria-label="PDF viewer">
          <div className="document-pdf-viewer__header">
            <h3>{pdfPreview.fileName}</h3>
            <Button type="button" onClick={() => setPdfPreview(null)}>
              Close viewer
            </Button>
          </div>
          <iframe
            className="document-pdf-viewer__frame"
            src={pdfPreview.url}
            title={`PDF viewer: ${pdfPreview.fileName}`}
          />
        </section>
      )}
    </Card>
  );
}
