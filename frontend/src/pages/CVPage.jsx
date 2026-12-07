
import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  Upload,
  FileText,
  CheckCircle,
  Trash2,
  Brain,
  Users,
  Target,
  Briefcase
} from "lucide-react";
import "../App.css";
import { clearCurrentCVData } from "../utils/cvSession";

function CVPage() {
  const { setProfile } = useOutletContext();
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [matching, setMatching] = useState(false);

  const [message, setMessage] = useState("");
  const [extractedText, setExtractedText] = useState("");
  const [analysis, setAnalysis] = useState("");
  const [cvDetails, setCvDetails] = useState(null);
  const [linkedinEvidence, setLinkedinEvidence] = useState(null);
  const [linkedinScore, setLinkedinScore] = useState(null);
  const [matchResults, setMatchResults] = useState(null);
  const [jobResults, setJobResults] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (
      sessionStorage.getItem("careerLensCVWorkflowStarted") !== "true"
      && sessionStorage.getItem("careerLensCVAnalyzed") !== "true"
    ) {
      clearCurrentCVData();
    }
  }, []);

  // Select CV
  const handleUpload = (e) => {
    const selectedFile = e.target.files[0];

    setFile(null);

    if (!selectedFile) return;

    setMessage("");
    setError("");
    setExtractedText("");
    setAnalysis("");
    setCvDetails(null);
    setLinkedinEvidence(null);
    setLinkedinScore(null);
    setMatchResults(null);
    setJobResults(null);
    clearCurrentCVData();

    if (selectedFile.type !== "application/pdf") {
      alert("Please upload a PDF file.");
      return;
    }

    if (selectedFile.size > 5 * 1024 * 1024) {
      alert("PDF size must be less than 5 MB.");
      return;
    }

    setFile(selectedFile);
    sessionStorage.setItem("careerLensCVWorkflowStarted", "true");
  };

  // Upload CV to backend
  const submitCV = async () => {
    if (!file) return;

    setLoading(true);
    setError("");
    setMessage("");
    setExtractedText("");
    setAnalysis("");
    setCvDetails(null);
    setLinkedinEvidence(null);
    setLinkedinScore(null);
    setMatchResults(null);
    setJobResults(null);
    clearCurrentCVData();

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch(
        "http://127.0.0.1:8000/upload-cv",
        {
          method: "POST",
          body: formData
        }
      );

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
      sessionStorage.setItem(
        "careerLensExtractedText",
        data.extracted_text || ""
      );
      sessionStorage.setItem("careerLensCVWorkflowStarted", "true");

    } catch (err) {
      setError(err.message || "Backend connection failed.");
    } finally {
      setLoading(false);
    }
  };

  // Analyze CV, match profiles and recommend jobs
  const analyzeCV = async () => {
    if (!extractedText) return;

    setAnalyzing(true);
    setError("");
    setAnalysis("");
    setCvDetails(null);
    setLinkedinEvidence(null);
    setLinkedinScore(null);
    setMatchResults(null);
    setJobResults(null);

    try {
      // Step 1: Gemini CV Analysis
      const response = await fetch(
        "http://127.0.0.1:8000/analyze-cv",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            extracted_text: extractedText
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "CV analysis failed. Please try again."
        );
      }

      setAnalysis(data.analysis || "No analysis received.");
      setCvDetails(data);
      setLinkedinEvidence(data.linkedin_evidence || null);
      setLinkedinScore(data.linkedin_score || null);
      if (data.profile && typeof data.profile === "object") {
        setProfile(data.profile);
      }

      localStorage.setItem(
        "careerLensAnalysis",
        JSON.stringify(data)
      );
      sessionStorage.setItem("careerLensCVAnalyzed", "true");

      // Step 2: Get technical skills
      const skills = data.technical_skills || [];

      if (!skills.length) {
        throw new Error(
          "CV analyzed, but no technical skills were extracted for matching."
        );
      }

      setMatching(true);

      // Step 3: Match with professional profiles
      const matchResponse = await fetch(
        "http://127.0.0.1:8000/match-profiles",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            skills: skills
          })
        }
      );

      const matchData = await matchResponse.json();

      if (!matchResponse.ok) {
        throw new Error(
          matchData.detail || "Profile matching failed."
        );
      }

      setMatchResults(matchData);

      localStorage.setItem(
        "careerLensMatches",
        JSON.stringify(matchData)
      );

      // Step 4: Recommend matching jobs
      const jobResponse = await fetch(
        "http://127.0.0.1:8000/recommend-jobs",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            skills: skills
          })
        }
      );

      const jobData = await jobResponse.json();

      if (!jobResponse.ok) {
        throw new Error(
          jobData.detail || "Job recommendations failed."
        );
      }

      setJobResults(jobData);

      localStorage.setItem(
        "careerLensJobs",
        JSON.stringify(jobData)
      );

    } catch (err) {
      setError(
        err.message || "AI analysis or matching failed."
      );
    } finally {
      setAnalyzing(false);
      setMatching(false);
    }
  };

  // Remove selected CV
  const removeCV = () => {
    setFile(null);
    setMessage("");
    setError("");
    setExtractedText("");
    setAnalysis("");
    setCvDetails(null);
    setLinkedinEvidence(null);
    setLinkedinScore(null);
    setMatchResults(null);
    setJobResults(null);

    clearCurrentCVData();
  };

  // Job category styling
  const getCategoryStyle = (category) => {
    if (category === "High Match") {
      return {
        background: "#e1f5e8",
        color: "#168044"
      };
    }

    if (category === "Equivalent Match") {
      return {
        background: "#e5edff",
        color: "#315db5"
      };
    }

    return {
      background: "#fff0df",
      color: "#b66a18"
    };
  };

  // Separate jobs into categories
  const recommendations = jobResults?.recommendations || [];

  const highMatchJobs = recommendations.filter(
    (job) => job.match_category === "High Match"
  );

  const equivalentJobs = recommendations.filter(
    (job) => job.match_category === "Equivalent Match"
  );

  const lowMatchJobs = recommendations.filter(
    (job) => job.match_category === "Low Match"
  );

  const linkedinUrl = linkedinEvidence?.url_format_valid
    ? linkedinEvidence.linkedin_url || ""
    : "";
  const linkedinUrlStatus = linkedinEvidence?.url_status
    || "Not Available";
  const linkedinProfileStatus = linkedinEvidence?.profile_data_status
    || "Not Available";
  const linkedinEvidenceScore = linkedinScore?.score;
  const linkedinEvidenceMaxScore = linkedinScore?.max_score || 20;
  const linkedinEvidenceStatus = linkedinEvidenceScore === undefined
    ? "Not Available"
    : linkedinScore?.status || "Not Available";
  const linkedinEvidenceMessage = linkedinScore?.message
    || "Not Independently Verified.";
  const cvCandidateName = cvDetails?.candidate_name || "";
  const cvProfessionalSummary = cvDetails?.professional_summary || "";
  const cvTechnicalSkills = Array.isArray(cvDetails?.technical_skills)
    ? cvDetails.technical_skills
    : [];
  const cvSoftSkills = Array.isArray(cvDetails?.soft_skills)
    ? cvDetails.soft_skills
    : [];
  const cvEducation = Array.isArray(cvDetails?.education)
    ? cvDetails.education
    : [];
  const cvExperience = Array.isArray(cvDetails?.experience)
    ? cvDetails.experience
    : [];
  const cvProjects = Array.isArray(cvDetails?.projects)
    ? cvDetails.projects
    : [];
  const cvSuggestions = Array.isArray(cvDetails?.suggestions)
    ? cvDetails.suggestions
    : [];

  // Job card
  const renderJobCard = (job) => (
    <div
      key={job.job_role}
      className="task"
      style={{
        marginTop: "15px",
        padding: "18px",
        display: "block"
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "10px"
        }}
      >
        <h4 style={{ margin: 0 }}>
          {job.job_role}
        </h4>

        <span
          style={{
            ...getCategoryStyle(job.match_category),
            padding: "6px 12px",
            borderRadius: "20px",
            fontSize: "12px",
            fontWeight: "bold"
          }}
        >
          {job.match_category}
        </span>
      </div>

      <h2 style={{ color: "#6555d9", margin: "15px 0" }}>
        {job.match_score}% Match
      </h2>

      <p>
        <b>Matched Skills:</b>{" "}
        {(Array.isArray(job.matched_skills)
          ? job.matched_skills.join(", ")
          : "") || "None"}
      </p>

      <p>
        <b>Missing Skills:</b>{" "}
        {(Array.isArray(job.missing_skills)
          ? job.missing_skills.join(", ")
          : "") || "None"}
      </p>

      <p>
        <b>Total Required Skills:</b>{" "}
        {job.total_required_skills}
      </p>
    </div>
  );

  return (
    <div className="cv-page">

      <h2>My CV</h2>

      <p>
        Upload your resume to start your AI-powered career journey.
      </p>

      <div className="panel" style={{ marginTop: "25px" }}>

        <h3>Upload Your Resume</h3>

        <p>
          Upload your latest CV in PDF format (Maximum 5 MB).
        </p>

        {/* CV Upload */}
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

          <h3 style={{ margin: "15px" }}>
            Choose Your CV
          </h3>

          <p>Click here to select your PDF file</p>

          <input
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleUpload}
            hidden
          />
        </label>

        {/* Selected File */}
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
              onClick={removeCV}
            >
              <Trash2 size={15} />
              Remove
            </button>

          </div>
        )}

        {/* Submit CV */}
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

        {/* Upload Message */}
        {message && (
          <div style={{ color: "green", marginTop: "20px" }}>
            <CheckCircle size={18} />
            <p>{message}</p>
          </div>
        )}

        {/* Error */}
        {error && (
          <p style={{ color: "red", marginTop: "20px" }}>
            Error: {error}
          </p>
        )}

        {!extractedText && !loading && (
          <p
            style={{
              marginTop: "25px",
              color: "#777",
              background: "#f8f7ff",
              padding: "15px",
              borderRadius: "10px"
            }}
          >
            Please upload your CV to view your skills and recommendations.
          </p>
        )}

        {/* Extracted CV Text */}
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

            {/* Analyze Button */}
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

              {analyzing
                ? "Analyzing Your CV..."
                : "Analyze My CV"}
            </button>

          </div>
        )}

        {/* Gemini Analysis */}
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

        {cvDetails && (
          <div
            className="panel"
            style={{
              marginTop: "30px",
              padding: "20px",
              background: "#f5f4fa"
            }}
          >
            <h3 style={{ color: "#6555d9", marginTop: 0 }}>
              Extracted CV Details
            </h3>

            {cvCandidateName && (
              <p><b>Candidate Name:</b> {cvCandidateName}</p>
            )}
            {cvProfessionalSummary && (
              <p><b>Professional Summary:</b> {cvProfessionalSummary}</p>
            )}

            {[
              ["Technical Skills", cvTechnicalSkills],
              ["Soft Skills", cvSoftSkills],
              ["Education", cvEducation],
              ["Experience", cvExperience],
              ["Projects", cvProjects],
              ["Suggestions", cvSuggestions]
            ].map(([title, items]) => (
              <div key={title} style={{ marginTop: "12px" }}>
                <b>{title}:</b>
                {items.length > 0 ? (
                  <ul style={{ marginTop: "6px", marginBottom: 0 }}>
                    {items.map((item, index) => (
                      <li key={`${title}-${index}`}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <span> Not available</span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* LinkedIn Evidence */}
        {analysis && (
          <div
            className="panel"
            style={{
              marginTop: "30px",
              padding: "20px",
              background: "#f5f4fa"
            }}
          >
            <h3 style={{ color: "#6555d9", marginTop: 0 }}>
              LinkedIn Evidence
            </h3>

            <p>
              <b>Extracted LinkedIn URL:</b>{" "}
              {linkedinUrl ? (
                <a
                  href={linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "#6555d9" }}
                >
                  {linkedinUrl}
                </a>
              ) : (
                "Not Available"
              )}
            </p>

            <p>
              <b>URL Format Status:</b> {linkedinUrlStatus}
            </p>

            <p>
              <b>Profile Verification Status:</b>{" "}
              {linkedinProfileStatus}
            </p>

            <p>
              <b>Evidence Score:</b>{" "}
              {linkedinEvidenceScore ?? 0}/{linkedinEvidenceMaxScore}
              {" - "}
              {linkedinEvidenceStatus}
            </p>

            <p style={{ marginBottom: 0 }}>
              {linkedinEvidenceMessage}
            </p>
          </div>
        )}

        {/* Matching Loading */}
        {matching && (
          <div style={{ marginTop: "25px", color: "#6555d9" }}>
            <Users size={20} />

            <p>
              Matching your skills with professional profiles and recommending jobs...
            </p>
          </div>
        )}

        {/* Professional Profile Matching Results */}
        {matchResults && (
          <div
            className="panel"
            style={{
              marginTop: "30px",
              padding: "20px",
              background: "#f5f4fa"
            }}
          >

            <h3 style={{ color: "#6555d9" }}>
              <Users size={22} />
              Professional Profile Matching
            </h3>

            <p>
              <b>Total Profiles:</b>{" "}
              {matchResults.total_profiles}
            </p>

            <p>
              <b>Your Technical Skills:</b>{" "}
              {matchResults.cv_skills.join(", ")}
            </p>

            <h3 style={{ marginTop: "25px" }}>
              Top Matching Profiles
            </h3>

            {matchResults.matches.length === 0 && (
              <p>No matching profiles found.</p>
            )}

            {matchResults.matches.map((profile) => (
              <div
                key={profile.profile_id}
                className="task"
                style={{
                  marginTop: "15px",
                  padding: "18px",
                  display: "block"
                }}
              >

                <h4>{profile.name}</h4>

                <p>{profile.job_title}</p>

                <p>
                  <b>Matched Skills:</b>{" "}
                  {profile.matched_skills.join(", ") || "None"}
                </p>

                <p>
                  <b>Profile Type:</b>{" "}
                  {profile.profile_type}
                </p>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    marginTop: "12px",
                    color: "#6555d9"
                  }}
                >
                  <Target size={20} />

                  <h3 style={{ margin: 0 }}>
                    {profile.match_percentage}% Match
                  </h3>
                </div>

              </div>
            ))}

          </div>
        )}

        {/* Job Recommendations */}
        {jobResults && (
          <div
            className="panel"
            style={{
              marginTop: "30px",
              padding: "20px",
              background: "#f5f4fa"
            }}
          >

            <h3 style={{ color: "#6555d9" }}>
              <Briefcase size={22} />
              CV Job Recommendations
            </h3>

            <p>
              <b>Total Job Roles:</b>{" "}
              {jobResults.total_job_roles}
            </p>

            <p>
              Jobs are categorized according to your CV skill match.
            </p>

            {recommendations.length === 0 && (
              <p>No job recommendations available.</p>
            )}

            {/* High Match */}
            <div style={{ marginTop: "25px" }}>
              <h3 style={{ color: "#168044" }}>
                High Match Jobs (70–100%)
              </h3>
              {highMatchJobs.length > 0
                ? highMatchJobs.map(renderJobCard)
                : <p>No high match jobs found.</p>}
            </div>

            {/* Equivalent Match */}
            <div style={{ marginTop: "25px" }}>
              <h3 style={{ color: "#315db5" }}>
                Equivalent Match Jobs (40–69%)
              </h3>
              {equivalentJobs.length > 0
                ? equivalentJobs.map(renderJobCard)
                : <p>No equivalent match jobs found.</p>}
            </div>

            {/* Low Match */}
            <div style={{ marginTop: "25px" }}>
              <h3 style={{ color: "#b66a18" }}>
                Low Match Jobs (0–39%)
              </h3>
              {lowMatchJobs.length > 0
                ? lowMatchJobs.map(renderJobCard)
                : <p>No low match jobs found.</p>}
            </div>

          </div>
        )}

      </div>
    </div>
  );
}

export default CVPage;
