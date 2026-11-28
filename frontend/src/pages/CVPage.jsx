import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Brain,
  CheckCircle2,
  FileText,
  Loader2,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { api } from "../api";

const toLines = (arr) => (Array.isArray(arr) ? arr.join("\n") : "");
const fromLines = (text) =>
  text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

const fromCommaList = (text) =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

function CVPage() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [applyToProfile, setApplyToProfile] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [savingReview, setSavingReview] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [loadingList, setLoadingList] = useState(true);

  const [cvs, setCvs] = useState([]);
  const [activeCV, setActiveCV] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [analysisText, setAnalysisText] = useState("");

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    summary: "",
    skillsText: "",
    educationText: "",
    experienceText: "",
    projectsText: "",
    certificationsText: "",
  });

  const populateReviewForm = useCallback((cvRecord) => {
    const ext = cvRecord?.extracted_data || {};
    setForm({
      full_name: ext.full_name || "",
      email: ext.email || "",
      phone: ext.phone || "",
      summary: ext.summary || "",
      skillsText: Array.isArray(ext.skills) ? ext.skills.join(", ") : "",
      educationText: toLines(ext.education),
      experienceText: toLines(ext.experience),
      projectsText: toLines(ext.projects),
      certificationsText: toLines(ext.certifications),
    });
    setAnalysisText(cvRecord?.ai_analysis?.analysis || "");
  }, []);

  useEffect(() => {
    let active = true;
    api
      .listCVs()
      .then(async (res) => {
        if (!active) return;
        const list = res.cvs || [];
        setCvs(list);
        if (list.length > 0) {
          const full = await api.getCV(list[0].id);
          if (active) {
            setActiveCV(full.cv);
            populateReviewForm(full.cv);
          }
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load saved CVs.");
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [populateReviewForm]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    setError("");
    setMessage("");
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".pdf") && !lower.endsWith(".docx")) {
      setError("Unsupported file type. Please choose a PDF or DOCX file.");
      setSelectedFile(null);
      return;
    }

    if (file.size === 0) {
      setError("Selected file is empty (0 bytes).");
      setSelectedFile(null);
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("File size must be 5 MB or less.");
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setError("");
    setMessage("");

    try {
      const data = await api.uploadCV(selectedFile, applyToProfile);
      setActiveCV(data.cv);
      populateReviewForm(data.cv);
      setMessage(
        `${data.message} (Method: ${data.extraction_method}${data.ocr_used ? ", Tesseract OCR used" : ""})`
      );
      setSelectedFile(null);
      const listRes = await api.listCVs();
      setCvs(listRes.cvs || []);
    } catch (err) {
      setError(err.message || "CV upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSelectCV = async (cvId) => {
    setError("");
    setMessage("");
    try {
      const res = await api.getCV(cvId);
      setActiveCV(res.cv);
      populateReviewForm(res.cv);
    } catch (err) {
      setError(err.message || "Unable to load selected CV.");
    }
  };

  const handleDeleteCV = async (cvId) => {
    setError("");
    setMessage("");
    try {
      await api.deleteCV(cvId);
      const remaining = cvs.filter((item) => item.id !== cvId);
      setCvs(remaining);
      if (activeCV?.id === cvId) {
        if (remaining.length > 0) {
          const next = await api.getCV(remaining[0].id);
          setActiveCV(next.cv);
          populateReviewForm(next.cv);
        } else {
          setActiveCV(null);
          setAnalysisText("");
        }
      }
      setMessage("CV deleted.");
    } catch (err) {
      setError(err.message || "Failed to delete CV.");
    }
  };

  const handleSaveExtracted = async (e) => {
    e.preventDefault();
    if (!activeCV) return;
    setSavingReview(true);
    setError("");
    setMessage("");

    try {
      const res = await api.updateCVExtracted(activeCV.id, {
        full_name: form.full_name,
        email: form.email,
        phone: form.phone,
        summary: form.summary,
        skills: fromCommaList(form.skillsText),
        education: fromLines(form.educationText),
        experience: fromLines(form.experienceText),
        projects: fromLines(form.projectsText),
        certifications: fromLines(form.certificationsText),
        sync_to_profile: true,
      });
      setActiveCV(res.cv);
      populateReviewForm(res.cv);
      setMessage("Reviewed CV details saved to database and synced to your Career Profile.");
    } catch (err) {
      setError(err.message || "Failed to save reviewed details.");
    } finally {
      setSavingReview(false);
    }
  };

  const handleGeminiAnalysis = async () => {
    if (!activeCV?.extracted_text) return;
    setAnalyzing(true);
    setError("");
    try {
      const data = await api.analyzeCV(activeCV.extracted_text, activeCV.id);
      setAnalysisText(data.analysis || "");
      setMessage("AI career analysis generated and saved.");
    } catch (err) {
      setError(err.message || "AI career analysis unavailable.");
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div>
      <header className="topbar">
        <div>
          <h1>CV Upload &amp; Review</h1>
          <p>Upload PDF or DOCX resumes, extract real content with OCR fallback, and verify extracted fields.</p>
        </div>
      </header>

      {error && (
        <div className="alert alert-error">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="alert alert-success">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{message}</span>
        </div>
      )}

      <div className="two-col" style={{ marginBottom: 22 }}>
        <section className="panel">
          <h3>Upload Resume (PDF or DOCX)</h3>
          <p className="panel-sub">Maximum 5 MB. Scanned PDFs automatically fall back to Tesseract OCR when available.</p>

          <label className="upload-dropzone">
            <Upload size={34} color="#2563eb" />
            <h4 style={{ marginTop: 10, color: "#0f172a" }}>Choose a PDF or DOCX file</h4>
            <p className="panel-sub">Click to browse from your computer</p>
            <input
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={handleFileChange}
              hidden
            />
          </label>

          {selectedFile && (
            <div className="list-row" style={{ marginTop: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <FileText size={18} color="#2563eb" />
                <div>
                  <strong style={{ fontSize: 13 }}>{selectedFile.name}</strong>
                  <p style={{ fontSize: 12, color: "#64748b" }}>
                    {(selectedFile.size / 1024).toFixed(1)} KB
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedFile(null)}
                disabled={uploading}
              >
                <Trash2 size={14} /> Clear
              </button>
            </div>
          )}

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13,
              color: "#334155",
              marginTop: 14,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={applyToProfile}
              onChange={(e) => setApplyToProfile(e.target.checked)}
            />
            Sync extracted details into my Career Profile automatically
          </label>

          <button
            type="button"
            className="btn btn-primary"
            style={{ marginTop: 16 }}
            disabled={!selectedFile || uploading}
            onClick={handleUpload}
          >
            {uploading && <Loader2 size={16} />}
            {uploading ? "Processing CV..." : "Upload & Extract CV"}
          </button>
        </section>

        <section className="panel">
          <h3>Saved CV History</h3>
          <p className="panel-sub">Select a previously uploaded CV to review or edit.</p>

          {loadingList ? (
            <p className="panel-sub" style={{ marginTop: 16 }}>
              Loading saved CVs...
            </p>
          ) : cvs.length === 0 ? (
            <p className="panel-sub" style={{ marginTop: 16 }}>
              No CVs uploaded yet. Upload your first PDF or DOCX resume on the left.
            </p>
          ) : (
            <div style={{ marginTop: 12 }}>
              {cvs.map((item) => (
                <div key={item.id} className="list-row">
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ fontSize: 13.5 }}>{item.original_filename}</strong>
                    <p style={{ fontSize: 12, color: "#64748b" }}>
                      {item.file_type.toUpperCase()} &bull; {item.page_count} page(s) &bull;{" "}
                      {item.extraction_method}
                      {item.ocr_used ? " (OCR)" : ""}
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${activeCV?.id === item.id ? "btn-primary" : "btn-secondary"}`}
                      onClick={() => handleSelectCV(item.id)}
                    >
                      {activeCV?.id === item.id ? "Selected" : "Review"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDeleteCV(item.id)}
                      title="Delete CV"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {activeCV && (
        <div className="two-col">
          <section className="panel">
            <h3>Review &amp; Correct Extracted Information</h3>
            <p className="panel-sub">
              Confirm or correct the extracted fields for <b>{activeCV.original_filename}</b> before saving.
            </p>

            <form onSubmit={handleSaveExtracted} style={{ marginTop: 16 }}>
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="cv-name">Full Name</label>
                  <input
                    id="cv-name"
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="cv-email">Email</label>
                  <input
                    id="cv-email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="cv-phone">Phone Number</label>
                <input
                  id="cv-phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>

              <div className="form-field">
                <label htmlFor="cv-summary">Summary</label>
                <textarea
                  id="cv-summary"
                  rows={2}
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                />
              </div>

              <div className="form-field">
                <label htmlFor="cv-skills">Skills (comma-separated)</label>
                <textarea
                  id="cv-skills"
                  rows={2}
                  value={form.skillsText}
                  onChange={(e) => setForm({ ...form, skillsText: e.target.value })}
                  placeholder="Python, FastAPI, React, SQL"
                />
              </div>

              <div className="form-field">
                <label htmlFor="cv-edu">Education (one entry per line)</label>
                <textarea
                  id="cv-edu"
                  rows={3}
                  value={form.educationText}
                  onChange={(e) => setForm({ ...form, educationText: e.target.value })}
                />
              </div>

              <div className="form-field">
                <label htmlFor="cv-exp">Work Experience (one entry per line)</label>
                <textarea
                  id="cv-exp"
                  rows={3}
                  value={form.experienceText}
                  onChange={(e) => setForm({ ...form, experienceText: e.target.value })}
                />
              </div>

              <div className="form-field">
                <label htmlFor="cv-proj">Projects (one entry per line)</label>
                <textarea
                  id="cv-proj"
                  rows={2}
                  value={form.projectsText}
                  onChange={(e) => setForm({ ...form, projectsText: e.target.value })}
                />
              </div>

              <div className="form-field">
                <label htmlFor="cv-cert">Certifications (one entry per line)</label>
                <textarea
                  id="cv-cert"
                  rows={2}
                  value={form.certificationsText}
                  onChange={(e) => setForm({ ...form, certificationsText: e.target.value })}
                />
              </div>

              <button type="submit" className="btn btn-primary" disabled={savingReview}>
                {savingReview ? <Loader2 size={16} /> : <Save size={16} />}
                {savingReview ? "Saving..." : "Save Reviewed Details"}
              </button>
            </form>
          </section>

          <section className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <div>
                <h3>Extracted Raw Text</h3>
                <p className="panel-sub">
                  Status: <span className="badge badge-blue">{activeCV.extraction_method}</span>
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleGeminiAnalysis}
                disabled={analyzing || !activeCV.extracted_text}
              >
                {analyzing ? <Loader2 size={14} /> : <Brain size={14} />}
                {analyzing ? "Analyzing..." : "AI Career Review"}
              </button>
            </div>

            <pre className="raw-text-box" style={{ marginTop: 14 }}>
              {activeCV.extracted_text || "No raw text available."}
            </pre>

            {analysisText && (
              <div style={{ marginTop: 20 }}>
                <h4 style={{ fontSize: 14, color: "#0f172a", marginBottom: 8 }}>
                  Gemini Career Analysis
                </h4>
                <pre className="raw-text-box">{analysisText}</pre>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default CVPage;
