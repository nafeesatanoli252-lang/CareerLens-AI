export function getCurrentCVAnalysis() {
  if (sessionStorage.getItem("careerLensCVAnalyzed") !== "true") {
    return null;
  }

  try {
    const analysis = JSON.parse(
      localStorage.getItem("careerLensAnalysis") || "null"
    );
    return analysis && typeof analysis === "object" ? analysis : null;
  } catch {
    return null;
  }
}

export function getCurrentRecommendations() {
  if (!getCurrentCVAnalysis()) return null;

  try {
    const recommendations = JSON.parse(
      localStorage.getItem("careerLensJobs") || "null"
    );
    return recommendations
      && Array.isArray(recommendations.recommendations)
      ? recommendations
      : null;
  } catch {
    return null;
  }
}

export function getCurrentProfileMatches() {
  if (!getCurrentCVAnalysis()) return null;

  try {
    const matches = JSON.parse(
      localStorage.getItem("careerLensMatches") || "null"
    );
    return matches && Array.isArray(matches.matches) ? matches : null;
  } catch {
    return null;
  }
}

export function getCurrentCVText() {
  const text = sessionStorage.getItem("careerLensExtractedText") || "";
  return text.trim() ? text : "";
}

export function clearCurrentCVData() {
  localStorage.removeItem("careerLensAnalysis");
  localStorage.removeItem("careerLensMatches");
  localStorage.removeItem("careerLensJobs");
  sessionStorage.removeItem("careerLensCVAnalyzed");
  sessionStorage.removeItem("careerLensExtractedText");
  sessionStorage.removeItem("careerLensCVWorkflowStarted");
}

export function getProfileCompletion(profile) {
  const checks = [
    Boolean(profile?.full_name?.trim()),
    Boolean(profile?.email?.trim()),
    Boolean(profile?.phone?.trim()),
    Boolean(profile?.location?.trim()),
    Boolean(profile?.linkedin_url?.trim()),
    Boolean(profile?.github_url?.trim() || profile?.portfolio_url?.trim()),
    Boolean(profile?.education?.length),
    Boolean(profile?.experience?.length),
    Boolean(
      profile?.technical_skills?.length
      || profile?.soft_skills?.length
    ),
    Boolean(profile?.projects?.length)
  ];

  return Math.round(
    checks.filter(Boolean).length / checks.length * 100
  );
}
