import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, BookOpen, CheckCircle2, Sparkles } from "lucide-react";
import { api } from "../api";

const DEFAULT_CAREERS = [
  "Python Developer",
  "Frontend Developer",
  "Flutter Developer",
  "Full Stack Developer",
  "AI / ML Engineer",
];

function SkillGapPage() {
  const [career, setCareer] = useState("Python Developer");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api
      .getSkillGap(career)
      .then((data) => {
        if (active) {
          setResult(data);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to evaluate skill gap.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [career]);

  const handleCareerChange = (nextCareer) => {
    setLoading(true);
    setCareer(nextCareer);
  };

  const careers = result?.available_careers || DEFAULT_CAREERS;
  const profileSkills = result?.profile_skills || [];
  const matchedSkills = result?.matched_skills || [];
  const missingSkills = result?.missing_skills || [];

  return (
    <div>
      <header className="topbar">
        <div>
          <h1>Skill Gap Analysis</h1>
          <p>Compare your persisted Career Profile skills against target career role requirements.</p>
        </div>
      </header>

      {error && (
        <div className="alert alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {!loading && profileSkills.length === 0 && (
        <div className="alert alert-warning">
          <span>
            No skills are saved in your profile yet. Upload your CV on the{" "}
            <Link to="/cv"><b>CV Upload &amp; Review</b></Link> page or add skills on{" "}
            <Link to="/profile"><b>Career Profile</b></Link>.
          </span>
        </div>
      )}

      <section className="panel" style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
          <div>
            <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Sparkles size={18} color="#2563eb" /> Target Career Track
            </h3>
            <p className="panel-sub">Select a role to compare with your {profileSkills.length} saved skills.</p>
          </div>

          <div className="form-field" style={{ marginBottom: 0, minWidth: 240 }}>
            <select value={career} onChange={(e) => handleCareerChange(e.target.value)}>
              {careers.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="panel" style={{ textAlign: "center", padding: 40 }}>
          <p className="panel-sub">Calculating skill gap...</p>
        </div>
      ) : (
        result && (
          <>
            <section className="panel" style={{ marginBottom: 20 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3>{result.career} Readiness</h3>
                <span className="badge badge-blue">{result.readiness_percent}% Match</span>
              </div>
              <div
                style={{
                  marginTop: 12,
                  height: 10,
                  borderRadius: 999,
                  background: "#e2e8f0",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${result.readiness_percent}%`,
                    height: "100%",
                    background: "#2563eb",
                    transition: "width 0.25s ease",
                  }}
                />
              </div>
            </section>

            <div className="two-col">
              <section className="panel">
                <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <CheckCircle2 size={18} color="#059669" /> Matched Skills ({matchedSkills.length})
                </h3>
                {matchedSkills.length > 0 ? (
                  <div className="chip-list">
                    {matchedSkills.map((skill) => (
                      <span key={skill} className="chip">
                        {skill}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="panel-sub" style={{ marginTop: 10 }}>
                    No matching skills found in your Career Profile for this role yet.
                  </p>
                )}
              </section>

              <section className="panel">
                <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <BookOpen size={18} color="#d97706" /> Skills to Develop ({missingSkills.length})
                </h3>
                {missingSkills.length > 0 ? (
                  <div className="chip-list">
                    {missingSkills.map((skill) => (
                      <span
                        key={skill}
                        className="badge badge-amber"
                        style={{ padding: "5px 10px" }}
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="panel-sub" style={{ marginTop: 10 }}>
                    All tracked skills for {result.career} are present in your profile.
                  </p>
                )}
              </section>
            </div>
          </>
        )
      )}
    </div>
  );
}

export default SkillGapPage;
