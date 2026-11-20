
import { useState } from "react";
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  BookOpen
} from "lucide-react";

function SkillGapPage() {
  const [career, setCareer] = useState("Flutter Developer");
  const [showResults, setShowResults] = useState(false);

  // Get actual skills extracted by Gemini
  let cvAnalysis = null;

  try {
    cvAnalysis = JSON.parse(
      localStorage.getItem("careerLensAnalysis") || "null"
    );
  } catch {
    cvAnalysis = null;
  }

  const existingSkills = Array.isArray(cvAnalysis?.existing_skills)
    ? cvAnalysis.existing_skills
    : [];

  // Skills required for each career
  const careerRequirements = {
    "Flutter Developer": [
      "Flutter",
      "Dart",
      "Firebase Firestore",
      "REST APIs",
      "State Management",
      "App Testing",
      "Git & GitHub"
    ],

    "Frontend Developer": [
      "HTML",
      "CSS",
      "JavaScript",
      "React",
      "REST APIs",
      "Git & GitHub"
    ],

    "Python Developer": [
      "Python",
      "Django",
      "REST APIs",
      "SQL",
      "Git & GitHub"
    ]
  };

  const analyzeSkills = () => {
    setShowResults(true);
  };

  // Compare skills without case sensitivity
  const normalize = (skill) => skill.trim().toLowerCase();

  const requiredSkills = careerRequirements[career] || [];

  const matchedSkills = requiredSkills.filter((required) =>
    existingSkills.some(
      (skill) => normalize(skill) === normalize(required)
    )
  );

  const missingSkills = requiredSkills.filter((required) =>
    !existingSkills.some(
      (skill) => normalize(skill) === normalize(required)
    )
  );

  return (
    <div style={{ padding: "30px" }}>
      <div style={{ marginBottom: "25px" }}>
        <h1>Skill Gap Analysis</h1>
        <p>
          Discover your existing skills and identify
          the skills you need to learn for your career.
        </p>
      </div>

      {!cvAnalysis && (
        <div style={{
          background: "#fff3cd",
          padding: "18px",
          borderRadius: "10px",
          marginBottom: "20px"
        }}>
          <p>
            Please upload and analyze your CV first
            from the My CV page.
          </p>
        </div>
      )}

      <div style={{
        background: "white",
        padding: "25px",
        borderRadius: "12px",
        marginBottom: "25px"
      }}>
        <h3>
          <Sparkles size={20} /> Select Your Career Goal
        </h3>

        <select
          value={career}
          onChange={(e) => {
            setCareer(e.target.value);
            setShowResults(false);
          }}
          style={{
            padding: "12px",
            width: "100%",
            maxWidth: "400px",
            marginTop: "12px"
          }}
        >
          <option>Flutter Developer</option>
          <option>Frontend Developer</option>
          <option>Python Developer</option>
        </select>

        <br /><br />

        <button
          onClick={analyzeSkills}
          disabled={!cvAnalysis || existingSkills.length === 0}
          style={{
            padding: "12px 22px",
            background: "#6c4ce4",
            color: "white",
            border: "none",
            borderRadius: "8px",
            cursor: "pointer",
            opacity: !cvAnalysis || existingSkills.length === 0 ? 0.5 : 1
          }}
        >
          Analyze Skills
        </button>
      </div>

      {showResults && (
        <div>
          <p style={{ color: "#777" }}>
            Skill comparison based on your uploaded CV for {career}.
          </p>

          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
            gap: "20px"
          }}>
            <div style={{
              background: "white",
              padding: "22px",
              borderRadius: "12px"
            }}>
              <h3>
                <CheckCircle2 color="green" /> Existing Skills
              </h3>

              {matchedSkills.length > 0 ? (
                matchedSkills.map((skill) => (
                  <p key={skill}>✓ {skill}</p>
                ))
              ) : (
                <p>No matching skills found in your CV.</p>
              )}
            </div>

            <div style={{
              background: "white",
              padding: "22px",
              borderRadius: "12px"
            }}>
              <h3>
                <AlertCircle color="orange" /> Skills to Learn
              </h3>

              {missingSkills.length > 0 ? (
                missingSkills.map((skill) => (
                  <p key={skill}>• {skill}</p>
                ))
              ) : (
                <p>All required skills are mentioned in your CV!</p>
              )}
            </div>
          </div>

          <div style={{
            background: "white",
            padding: "22px",
            borderRadius: "12px",
            marginTop: "20px"
          }}>
            <h3>
              <BookOpen /> Learning Recommendations
            </h3>
            {missingSkills.length > 0 ? (
              <>
                <p>Focus on learning these skills:</p>
                {missingSkills.map((skill) => (
                  <p key={skill}>📚 {skill}</p>
                ))}
              </>
            ) : (
              <p>Your CV mentions all the selected career requirements.</p>
            )}
          </div>

          <p style={{ color: "#777", fontSize: "13px", marginTop: "15px" }}>
            Note: Skills to learn are requirements not found in your CV.
            They do not necessarily mean you have no knowledge of them.
          </p>
        </div>
      )}
    </div>
  );
}

export default SkillGapPage;
