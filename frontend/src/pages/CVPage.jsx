
import { useState } from "react";
import { Upload, FileText, CheckCircle, Trash2, Brain } from "lucide-react";
import "../App.css";

function CVPage() {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [message, setMessage] = useState("");
  const [extractedText, setExtractedText] = useState("");
  const [analysis, setAnalysis] = useState("");
  const [error, setError] = useState("");

  const handleUpload = (e) => {
    const selectedFile = e.target.files[0];

    if (!selectedFile) return;

    setMessage("");
    setError("");
    setExtractedText("");
    setAnalysis("");

    if (selectedFile.type !== "application/pdf") {
      alert("Please upload a PDF file.");
      return;
    }

    if (selectedFile.size > 5 * 1024 * 1024) {
      alert("PDF size must be less than 5 MB.");
      return;
    }

    setFile(selectedFile);
  };

  const submitCV = async () => {
    if (!file) return;

    setLoading(true);
    setError("");
    setMessage("");
    setExtractedText("");
    setAnalysis("");

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch("http://127.0.0.1:8000/upload-cv", {
        method: "POST",
        body: formData
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "CV upload failed. Please try again."
        );
      }

      setMessage(data.message);
      setExtractedText(data.extracted_text || "");

    } catch (err) {
      setError(err.message || "Backend connection failed.");
    } finally {
      setLoading(false);
    }
  };

  // Send extracted CV text to Gemini
  const analyzeCV = async () => {
    if (!extractedText) return;

    setAnalyzing(true);
    setError("");
    setAnalysis("");

    try {
      const response = await fetch("http://127.0.0.1:8000/analyze-cv", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          extracted_text: extractedText
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "CV analysis failed. Please try again."
        );
      }

      setAnalysis(data.analysis || "No analysis received.");

localStorage.setItem("careerLensAnalysis", JSON.stringify(data));

    } catch (err) {
      setError(err.message || "AI analysis failed.");
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="cv-page">
      <h2>My CV</h2>
      <p>Upload your resume to start your AI-powered career journey.</p>

      <div className="panel" style={{ marginTop: "25px" }}>
        <h3>Upload Your Resume</h3>
        <p>Upload your latest CV in PDF format (Maximum 5 MB).</p>

        <label
          style={{
            display: "block",
            border: "2px dashed #aaa0e8",
            borderRadius: "12px",
            padding: "45px 20px",
            textAlign: "center",
            marginTop: "25px",
            cursor: "pointer"
          }}
        >
          <Upload size={40} color="#6555d9" />
          <h3 style={{ margin: "15px" }}>Choose Your CV</h3>
          <p>Click here to select your PDF file</p>

          <input
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleUpload}
            hidden
          />
        </label>

        {file && (
          <div className="task" style={{ marginTop: "20px" }}>
            <FileText color="#6555d9" />

            <div>
              <b>{file.name}</b>
              <p>{(file.size / 1024).toFixed(1)} KB</p>
            </div>

            <CheckCircle color="green" />

            <button
              className="small-btn"
              disabled={loading || analyzing}
              onClick={() => {
                setFile(null);
                setMessage("");
                setError("");
                setExtractedText("");
                setAnalysis("");
              }}
            >
              <Trash2 size={15} />
              Remove
            </button>
          </div>
        )}

        <button
          className="primary-btn"
          disabled={!file || loading || analyzing}
          onClick={submitCV}
          style={{
            background: "#6555d9",
            color: "white",
            opacity: file && !loading ? 1 : 0.5
          }}
        >
          {loading ? "Uploading..." : "Submit CV"}
        </button>

        {message && (
          <div style={{ color: "green", marginTop: "20px" }}>
            <CheckCircle size={18} />
            <p>{message}</p>
          </div>
        )}

        {error && (
          <p style={{ color: "red", marginTop: "20px" }}>
            Error: {error}
          </p>
        )}

        {extractedText && (
          <div style={{ marginTop: "25px" }}>
            <h3>Extracted CV Text</h3>

            <pre
              style={{
                background: "#f5f4fa",
                padding: "15px",
                borderRadius: "10px",
                whiteSpace: "pre-wrap",
                overflowWrap: "break-word",
                maxHeight: "400px",
                overflowY: "auto",
                color: "#333",
                fontSize: "14px"
              }}
            >
              {extractedText}
            </pre>

            <button
              className="primary-btn"
              disabled={analyzing}
              onClick={analyzeCV}
              style={{
                background: "#6555d9",
                color: "white",
                marginTop: "20px",
                opacity: analyzing ? 0.6 : 1
              }}
            >
              <Brain size={18} />
              {analyzing ? "Analyzing Your CV..." : "Analyze My CV"}
            </button>
          </div>
        )}

        {analysis && (
          <div
            className="panel"
            style={{
              marginTop: "30px",
              padding: "20px",
              background: "#f5f4fa"
            }}
          >
            <h3 style={{ color: "#6555d9" }}>
              <Brain size={22} />
              AI-Powered CV Analysis
            </h3>

            <div
              style={{
                whiteSpace: "pre-wrap",
                overflowWrap: "break-word",
                lineHeight: "1.7",
                color: "#333"
              }}
            >
              {analysis}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default CVPage;
