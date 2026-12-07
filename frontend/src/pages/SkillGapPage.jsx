
import { useState, useEffect } from "react";
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  Brain,
  Star,
  ClipboardCheck
} from "lucide-react";
import { getCurrentCVAnalysis } from "../utils/cvSession";

const API = "http://127.0.0.1:8000";

function SkillGapPage() {
  const [career, setCareer] = useState("Flutter Developer");
  const [showResults, setShowResults] = useState(false);
  const [jobRoles, setJobRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Skill assessment states
  const [selectedSkill, setSelectedSkill] = useState("");
  const [selfRating, setSelfRating] = useState(3);
  const [ratingSaved, setRatingSaved] = useState(false);

  const [questions, setQuestions] = useState([]);
  const [testId, setTestId] = useState("");
  const [answers, setAnswers] = useState({});
  const [testLoading, setTestLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [testResult, setTestResult] = useState(null);
  const [overallScore, setOverallScore] = useState(null);
  const [assessmentError, setAssessmentError] = useState("");
  const [ratingLoading, setRatingLoading] = useState(false);
  const [cvJobRecommendations, setCvJobRecommendations] = useState(null);
  const [cvJobLoading, setCvJobLoading] = useState(false);
  const [cvJobError, setCvJobError] = useState("");

  const cardStyle = {
    background: "white",
    padding: "22px",
    borderRadius: "12px",
    marginBottom: "20px"
  };

  // Load job roles from backend
  useEffect(() => {
    const fetchJobRoles = async () => {
      try {
        const response = await fetch(`${API}/job-roles`);

        if (!response.ok) {
          throw new Error("Failed to load job roles");
        }

        const data = await response.json();
        setJobRoles(data);

        if (data.length > 0) {
          setCareer((current) =>
            data.some((role) => role.role_name === current)
              ? current
              : data[0].role_name
          );
        }
      } catch {
        setError("Unable to load job roles. Please start the backend.");
      } finally {
        setLoading(false);
      }
    };

    fetchJobRoles();
  }, []);




  const cvAnalysis = getCurrentCVAnalysis();

  const hasCV = Boolean(cvAnalysis);

  // Extract CV skills
  const existingSkills = Array.isArray(cvAnalysis?.technical_skills)
    ? cvAnalysis.technical_skills
    : Array.isArray(cvAnalysis?.existing_skills)
      ? cvAnalysis.existing_skills
      : [];

  // Selected career role
  const selectedRole = jobRoles.find(
    (role) => role.role_name === career
  );

  const requiredSkills = Array.isArray(selectedRole?.required_skills)
    ? selectedRole.required_skills
    : [];

  // Normalize skill names
  const normalize = (skill) =>
    typeof skill === "string"
      ? skill.trim().toLowerCase()
      : "";

  // Compare CV skills with job requirements
  const matchedSkills = requiredSkills.filter((required) =>
    existingSkills.some(
      (skill) => normalize(skill) === normalize(required)
    )
  );

  const missingSkills = requiredSkills.filter(
    (required) =>
      !matchedSkills.some(
        (matched) => normalize(matched) === normalize(required)
      )
  );

  // Combine available skills for assessment
  // CV skills + career required skills
  const allSkills = [
    ...new Map(
      [...existingSkills, ...requiredSkills]
        .filter(
          (skill) =>
            typeof skill === "string" && skill.trim()
        )
        .map((skill) => [normalize(skill), skill.trim()])
    ).values()
  ];

  // Select first available skill
  useEffect(() => {
    if (allSkills.length > 0) {
      const skillExists = allSkills.some(
        (skill) => normalize(skill) === normalize(selectedSkill)
      );

      if (!skillExists) {
        setSelectedSkill(allSkills[0]);
      }
    } else {
      setSelectedSkill("");
    }
  }, [career, jobRoles, cvAnalysis]);

  // Reset assessment when skill changes
  const resetAssessment = () => {
    setRatingSaved(false);
    setQuestions([]);
    setTestId("");
    setAnswers({});
    setTestResult(null);
    setOverallScore(null);
    setAssessmentError("");
    setCvJobRecommendations(null);
    setCvJobError("");
    setSelfRating(3);
  };

  const handleSkillChange = (e) => {
    setSelectedSkill(e.target.value);
    resetAssessment();
  };

  // Change career
  const handleCareerChange = (e) => {
    setCareer(e.target.value);
    setShowResults(false);
    resetAssessment();
  };

  // Save self-rating
  const saveRating = async () => {
    if (!selectedSkill) {
      setAssessmentError("Please select a skill first.");
      return;
    }

    if (ratingLoading) return;

    setAssessmentError("");
    setRatingLoading(true);

    try {
      const response = await fetch(`${API}/rate-skill`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          skill_name: selectedSkill,
          self_rating: Number(selfRating)
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to save rating.");
      }

      setRatingSaved(true);

      alert("Your self-rating has been saved successfully!");
    } catch (err) {
      setAssessmentError(err.message);
    } finally {
      setRatingLoading(false);
    }
  };

  // Generate AI skill test
  const generateTest = async () => {
    if (!selectedSkill) {
      setAssessmentError("Please select a skill first.");
      return;
    }

    if (!ratingSaved) {
      setAssessmentError("Please save your self-rating before generating the test.");
      return;
    }

    setTestLoading(true);
    setAssessmentError("");
    setQuestions([]);
    setTestResult(null);
    setOverallScore(null);
    setAnswers({});
    setTestId("");

    try {
      const response = await fetch(`${API}/generate-skill-test`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          skill_name: selectedSkill
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Test generation failed.");
      }

      setQuestions(data.questions || []);
      setTestId(data.test_id);
    } catch (err) {
      setAssessmentError(err.message);
    } finally {
      setTestLoading(false);
    }
  };

  // Select MCQ answer
  const selectAnswer = (questionId, answer) => {
    setAnswers((previous) => ({
      ...previous,
      [String(questionId)]: answer
    }));
  };

  // Submit AI skill test
  const submitTest = async () => {
    if (Object.keys(answers).length !== questions.length) {
      setAssessmentError("Please answer all questions before submitting.");
      return;
    }

    setSubmitting(true);
    setAssessmentError("");

    try {
      const response = await fetch(`${API}/submit-skill-test`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          test_id: testId,
          answers: answers
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Test submission failed.");
      }

      setTestResult(data);

      // Get combined overall score
      const scoreResponse = await fetch(
        `${API}/overall-skill-score/${encodeURIComponent(selectedSkill)}`
      );

      const scoreData = await scoreResponse.json();

      if (!scoreResponse.ok) {
        throw new Error(
          scoreData.detail || "Unable to calculate overall skill score."
        );
      }

      setOverallScore(scoreData);
    } catch (err) {
      setAssessmentError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const analyzeSkills = async () => {
    setShowResults(true);

    if (!hasCV || existingSkills.length === 0 || cvJobLoading) {
      setCvJobRecommendations(null);
      setCvJobError(
        hasCV
          ? "No technical skills were extracted from the CV."
          : ""
      );
      return;
    }

    setCvJobLoading(true);
    setCvJobError("");

    try {
      const response = await fetch(`${API}/recommend-jobs`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          skills: existingSkills
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to load CV job recommendations.");
      }

      setCvJobRecommendations(data);
    } catch (err) {
      setCvJobError(err.message || "Unable to load CV job recommendations.");
    } finally {
      setCvJobLoading(false);
    }
  };

  return (
    <div style={{ padding: "30px" }}>

      {/* Page Heading */}
      <div style={{ marginBottom: "25px" }}>
        <h1>Skill Gap Analysis</h1>
        <p>
          Discover your existing skills, assess your knowledge,
          and identify the skills you need to learn.
        </p>
      </div>

      {/* CV Warning */}
      {!hasCV && (
        <div style={{
          background: "#fff3cd",
          padding: "18px",
          borderRadius: "10px",
          marginBottom: "20px"
        }}>
          <strong>CV not uploaded.</strong>
          <p>
            You can still explore career requirements and take AI skill tests.
            Upload and analyze your CV to get personalized skill gap results.
          </p>
        </div>
      )}

      {/* Career Selection */}
      <div style={cardStyle}>
        <h3>
          <Sparkles size={20} /> Select Your Career Goal
        </h3>

        {loading ? (
          <p>Loading job roles...</p>
        ) : error ? (
          <p style={{ color: "red" }}>{error}</p>
        ) : (
          <select
            value={career}
            onChange={handleCareerChange}
            style={{
              padding: "12px",
              width: "100%",
              maxWidth: "400px",
              marginTop: "12px"
            }}
          >
            {jobRoles.map((role) => (
              <option key={role.id} value={role.role_name}>
                {role.role_name}
              </option>
            ))}
          </select>
        )}

        <br /><br />

        <button
          onClick={analyzeSkills}
          disabled={loading || !!error || !selectedRole || cvJobLoading}
          style={{
            padding: "12px 22px",
            background: "#6c4ce4",
            color: "white",
            border: "none",
            borderRadius: "8px",
            cursor: "pointer",
            opacity: loading || error || !selectedRole || cvJobLoading ? 0.5 : 1
          }}
        >
          {cvJobLoading ? "Loading Recommendations..." : "Analyze Skills"}
        </button>
      </div>

      {/* Skill Gap Results */}
      {showResults && selectedRole && (
        <div>

          <p style={{ color: "#777" }}>
            Career requirements for {career}.
          </p>

          {/* Existing Skills - Only when CV exists */}
          {hasCV && (
            <div style={cardStyle}>
              <h3>
                <CheckCircle2 color="green" /> Existing Skills
              </h3>

              <p style={{ color: "#777", fontSize: "13px" }}>
                Skills extracted from your uploaded CV.
              </p>

              {existingSkills.length > 0 ? (
                existingSkills.map((skill, index) => (
                  <p key={`${skill}-${index}`}>✓ {skill}</p>
                ))
              ) : (
                <p>No technical skills found in your CV.</p>
              )}
            </div>
          )}

          {/* Career Required Skills */}
          <div style={cardStyle}>
            <h3>
              <BookOpen /> Required Skills for {career}
            </h3>

            <p style={{ color: "#777", fontSize: "13px" }}>
              These skills come from the job role requirements stored in our database.
            </p>

            {requiredSkills.length > 0 ? (
              requiredSkills.map((skill) => (
                <p key={skill}>• {skill}</p>
              ))
            ) : (
              <p>No required skills are available for this role.</p>
            )}
          </div>

          {/* Matched and Missing Skills - Only when CV exists */}
          {hasCV && (
            <>
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
                gap: "20px"
              }}>

                <div style={cardStyle}>
                  <h3>
                    <CheckCircle2 color="green" /> Matched Skills
                  </h3>

                  {matchedSkills.length > 0 ? (
                    matchedSkills.map((skill) => (
                      <p key={skill}>✓ {skill}</p>
                    ))
                  ) : (
                    <p>No selected job requirements matched your CV skills.</p>
                  )}
                </div>

                <div style={cardStyle}>
                  <h3>
                    <AlertCircle color="orange" /> Skills to Learn
                  </h3>

                  {missingSkills.length > 0 ? (
                    missingSkills.map((skill) => (
                      <p key={skill}>• {skill}</p>
                    ))
                  ) : (
                    <p>
                      All required career skills are mentioned in your CV!
                    </p>
                  )}
                </div>
              </div>

              <div style={cardStyle}>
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
                  <p>Your CV mentions all selected career requirements.</p>
                )}
              </div>
            </>
          )}

          {/* CV-based job recommendations */}
          {hasCV && (
            <div style={cardStyle}>
              <h3>
                <BookOpen /> CV Job Recommendations
              </h3>

              <p style={{ color: "#777", fontSize: "13px" }}>
                These recommendations use technical skills extracted from your CV.
                Skill test scores are separate and are not used in this matching calculation.
              </p>

              {cvJobLoading && <p>Loading CV job recommendations...</p>}

              {cvJobError && (
                <p style={{ color: "red" }}>{cvJobError}</p>
              )}

              {cvJobRecommendations && (
                <>
                  <p>
                    <b>CV Skills:</b>{" "}
                    {(cvJobRecommendations.cv_skills || []).join(", ") || "None"}
                  </p>

                  {[
                    ["High Match Jobs (70–100%)", "High Match", "#168044"],
                    ["Equivalent Match Jobs (40–69%)", "Equivalent Match", "#315db5"],
                    ["Low Match Jobs (0–39%)", "Low Match", "#b66a18"]
                  ].map(([title, category, color]) => {
                    const categoryJobs = (
                      cvJobRecommendations.recommendations || []
                    ).filter((job) => job.match_category === category);

                    return (
                      <div key={category} style={{ marginTop: "20px" }}>
                        <h4 style={{ color }}>{title}</h4>

                        {categoryJobs.length === 0 ? (
                          <p>No {category.toLowerCase()} jobs found.</p>
                        ) : (
                          categoryJobs.map((job) => (
                            <div
                              key={job.job_role}
                              style={{
                                background: "white",
                                border: "1px solid #eee",
                                borderRadius: "10px",
                                padding: "15px",
                                marginTop: "10px"
                              }}
                            >
                              <h4 style={{ margin: "0 0 8px" }}>
                                {job.job_role}
                              </h4>
                              <p><b>Match Percentage:</b> {job.match_score}%</p>
                              <p>
                                <b>Matched Skills:</b>{" "}
                                {(job.matched_skills || []).join(", ") || "None"}
                              </p>
                              <p>
                                <b>Missing Skills:</b>{" "}
                                {(job.missing_skills || []).join(", ") || "None"}
                              </p>
                              <p><b>Match Category:</b> {job.match_category}</p>
                            </div>
                          ))
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          )}

          {/* AI Skill Assessment */}
          <div style={{
            ...cardStyle,
            border: "1px solid #e4ddff"
          }}>

            <h2>
              <Brain size={23} /> AI Skill Assessment
            </h2>

            <p style={{ color: "#666" }}>
              Rate your knowledge and take an AI-generated test
              for an individual skill.
            </p>

            <label style={{ display: "block", marginTop: "20px" }}>
              <strong>Select Skill</strong>
            </label>

            <select
              value={selectedSkill}
              onChange={handleSkillChange}
              style={{
                padding: "12px",
                width: "100%",
                maxWidth: "400px",
                marginTop: "8px"
              }}
            >
              {allSkills.map((skill) => (
                <option key={skill} value={skill}>
                  {skill}
                </option>
              ))}
            </select>

            {/* Self Rating */}
            <div style={{ marginTop: "25px" }}>
              <h3>
                <Star size={19} /> Rate Your Skill
              </h3>

              <p style={{ color: "#666", fontSize: "14px" }}>
                How would you rate your knowledge of {selectedSkill}?
              </p>

              <select
                value={selfRating}
                onChange={(e) => {
                  setSelfRating(Number(e.target.value));
                  setRatingSaved(false);
                  setOverallScore(null);
                }}
                style={{
                  padding: "12px",
                  width: "100%",
                  maxWidth: "200px"
                }}
              >
                <option value={1}>1 - Beginner</option>
                <option value={2}>2 - Basic</option>
                <option value={3}>3 - Intermediate</option>
                <option value={4}>4 - Advanced</option>
                <option value={5}>5 - Expert</option>
              </select>

              <br /><br />

              <button
                onClick={saveRating}
                disabled={ratingLoading}
                style={{
                  padding: "11px 20px",
                  background: "#198754",
                  color: "white",
                  border: "none",
                  borderRadius: "7px",
                  cursor: ratingLoading ? "wait" : "pointer",
                  opacity: ratingLoading ? 0.7 : 1
                }}
              >
                {ratingLoading ? "Saving..." : "Save Self-Rating"}
              </button>

              {ratingSaved && (
                <p style={{ color: "green" }}>
                  <CheckCircle2 size={16} /> Self-rating saved successfully.
                </p>
              )}
            </div>

            <hr style={{
              border: "none",
              borderTop: "1px solid #eee",
              margin: "25px 0"
            }} />

            {/* AI Test */}
            <h3>
              <ClipboardCheck size={20} /> AI Knowledge Test
            </h3>

            <p style={{ color: "#666", fontSize: "14px" }}>
              Generate 10 AI questions to evaluate your {selectedSkill} knowledge.
            </p>

            <button
              onClick={generateTest}
              disabled={testLoading || !selectedSkill || !ratingSaved}
              style={{
                padding: "12px 20px",
                background: "#6c4ce4",
                color: "white",
                border: "none",
                borderRadius: "7px",
                cursor: "pointer",
                opacity: testLoading || !ratingSaved ? 0.5 : 1
              }}
            >
              {testLoading ? "Generating Test..." : "Generate AI Skill Test"}
            </button>

            {!ratingSaved && (
              <p style={{ fontSize: "13px", color: "#777" }}>
                Save your self-rating first to unlock the test.
              </p>
            )}

            {assessmentError && (
              <p style={{ color: "red", marginTop: "15px" }}>
                {assessmentError}
              </p>
            )}

            {/* Generated Questions */}
            {questions.length > 0 && (
              <div style={{ marginTop: "25px" }}>
                <h3>{selectedSkill} - Skill Test</h3>

                <p>Total Questions: {questions.length}</p>

                {questions.map((question, index) => (
                  <div
                    key={question.id}
                    style={{
                      background: "#f8f7ff",
                      padding: "18px",
                      borderRadius: "10px",
                      marginBottom: "15px"
                    }}
                  >
                    <strong>
                      {index + 1}. {question.question}
                    </strong>

                    <div style={{ marginTop: "12px" }}>
                      {Object.entries(question.options || {}).map(
                        ([key, value]) => (
                          <label
                            key={key}
                            style={{
                              display: "block",
                              padding: "7px",
                              cursor: "pointer"
                            }}
                          >
                            <input
                              type="radio"
                              name={`question-${question.id}`}
                              value={key}
                              checked={answers[String(question.id)] === key}
                              onChange={() => selectAnswer(question.id, key)}
                              disabled={!!testResult}
                            />
                            {" "}{key}. {value}
                          </label>
                        )
                      )}
                    </div>
                  </div>
                ))}

                {!testResult && (
                  <button
                    onClick={submitTest}
                    disabled={submitting}
                    style={{
                      padding: "12px 22px",
                      background: "#198754",
                      color: "white",
                      border: "none",
                      borderRadius: "7px",
                      cursor: "pointer"
                    }}
                  >
                    {submitting ? "Submitting..." : "Submit Test"}
                  </button>
                )}
              </div>
            )}

            {/* Test Results */}
            {testResult && (
              <div style={{
                marginTop: "25px",
                padding: "20px",
                background: "#f0fff4",
                borderRadius: "10px"
              }}>
                <h3>
                  <CheckCircle2 color="green" /> Test Results
                </h3>

                <p>
                  Correct Answers: {testResult.correct_answers}
                  {" / "}
                  {testResult.total_questions}
                </p>
                <p>
                  Wrong Answers: {testResult.wrong_answers ?? (
                    testResult.total_questions - testResult.correct_answers
                  )}
                </p>

                <h2>AI Test Score: {testResult.test_score}%</h2>

                {testResult.results?.map((result, index) => (
                  <div
                    key={result.question_id}
                    style={{
                      padding: "12px",
                      background: "white",
                      borderRadius: "8px",
                      marginTop: "10px"
                    }}
                  >
                    <strong>
                      Question {index + 1}:{" "}
                      {result.is_correct ? "Correct" : "Incorrect"}
                    </strong>

                    <p>Your Answer: {result.your_answer || "Not answered"}</p>
                    <p>Correct Answer: {result.correct_answer}</p>
                    <p>Explanation: {result.explanation}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Overall Skill Score */}
            {overallScore && (
              <div style={{
                marginTop: "25px",
                padding: "22px",
                background: "#f4f0ff",
                borderRadius: "12px"
              }}>
                <h2>
                  <Sparkles color="#6c4ce4" /> Overall Skill Score
                </h2>

                <h1 style={{
                  color: "#6c4ce4",
                  fontSize: "38px"
                }}>
                  {overallScore.overall_skill_score}%
                </h1>

                <p>
                  Self-Rating: {overallScore.self_rating}/5
                </p>

                <p>
                  Self-Rating Percentage:{" "}
                  {overallScore.self_rating_percentage}%
                </p>

                <p>
                  AI Test Score: {overallScore.ai_test_score}%
                </p>

                <p style={{ fontSize: "13px", color: "#666" }}>
                  Overall Score = 40% Self-Rating + 60% AI Test Score
                </p>
              </div>
            )}
          </div>

          <p style={{
            color: "#777",
            fontSize: "13px",
            marginTop: "15px"
          }}>
            Note: CV-extracted skills are not automatically verified.
            Self-rating represents the user's own assessment, while
            the AI test provides an additional knowledge assessment.
          </p>

        </div>
      )}
    </div>
  );
}

export default SkillGapPage;
