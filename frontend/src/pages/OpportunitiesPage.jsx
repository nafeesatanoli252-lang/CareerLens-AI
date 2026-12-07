import { useEffect, useRef, useState } from "react";
import { BriefcaseBusiness } from "lucide-react";
import { getCurrentCVAnalysis, getCurrentRecommendations } from "../utils/cvSession";

const API = "http://127.0.0.1:8000";

const categories = [
  {
    name: "High Match",
    title: "High Match (70% or above)",
    color: "#168044"
  },
  {
    name: "Equivalent Match",
    title: "Equivalent Match (40% to below 70%)",
    color: "#315db5"
  },
  {
    name: "Low Match",
    title: "Low Match (below 40%)",
    color: "#b66a18"
  }
];

function OpportunitiesPage() {
  const [analysis] = useState(() => getCurrentCVAnalysis());
  const [results, setResults] = useState(() => getCurrentRecommendations());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestRef = useRef(null);

  const skills = Array.isArray(analysis?.technical_skills)
    ? analysis.technical_skills
    : [];

  useEffect(() => {
    if (!analysis) {
      setResults(null);
      setError("");
      setLoading(false);
      return;
    }

    const cached = getCurrentRecommendations();
    if (cached) {
      setResults(cached);
      return;
    }

    if (!skills.length) {
      setResults(null);
      setError("Your analyzed CV did not contain technical skills for job matching.");
      return;
    }

    setLoading(true);
    setError("");

    if (!requestRef.current) {
      requestRef.current = fetch(`${API}/recommend-jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skills })
      }).then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.detail || "Unable to load job recommendations.");
        }
        return data;
      });
    }

    requestRef.current
      .then((data) => {
        if (!Array.isArray(data.recommendations)) {
          throw new Error("The recommendations response was incomplete.");
        }
        setResults(data);
        localStorage.setItem("careerLensJobs", JSON.stringify(data));
      })
      .catch((requestError) => {
        setError(requestError.message || "Unable to load job recommendations.");
      })
      .finally(() => setLoading(false));
  }, [analysis]);

  return (
    <div style={{ padding: "30px" }}>
      <h1>Opportunities</h1>
      <p>Job recommendations are matched against technical skills from your analyzed CV.</p>

      {!analysis && (
        <div className="panel" style={{ marginTop: "24px" }}>
          Please upload and analyze your CV before viewing job recommendations.
        </div>
      )}

      {loading && <p style={{ marginTop: "24px" }}>Loading recommendations...</p>}
      {error && <p role="alert" style={{ color: "#b42318", marginTop: "24px" }}>{error}</p>}

      {results && (
        <div className="panel" style={{ marginTop: "24px" }}>
          <h3>
            <BriefcaseBusiness size={20} /> Recommended Jobs
          </h3>
          <p>
            <b>CV skills used:</b>{" "}
            {(Array.isArray(results.cv_skills) ? results.cv_skills : skills)
              .join(", ") || "None"}
          </p>

          {categories.map((category) => {
            const jobs = (results.recommendations || []).filter(
              (job) => job.match_category === category.name
            );

            return (
              <section key={category.name} style={{ marginTop: "24px" }}>
                <h3 style={{ color: category.color }}>{category.title}</h3>
                {jobs.length === 0 ? (
                  <p>No {category.name.toLowerCase()} opportunities available.</p>
                ) : (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
                      gap: "14px",
                      marginTop: "12px"
                    }}
                  >
                    {jobs.map((job) => (
                      <article
                        key={job.job_role}
                        className="panel"
                        style={{ padding: "18px" }}
                      >
                        <h4>{job.job_role}</h4>
                        <p><b>Match:</b> {job.match_score}%</p>
                        <p>
                          <b>Matched skills:</b>{" "}
                          {(job.matched_skills || []).join(", ") || "None"}
                        </p>
                        <p>
                          <b>Missing skills:</b>{" "}
                          {(job.missing_skills || []).join(", ") || "None"}
                        </p>
                        <p><b>Category:</b> {job.match_category}</p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default OpportunitiesPage;
