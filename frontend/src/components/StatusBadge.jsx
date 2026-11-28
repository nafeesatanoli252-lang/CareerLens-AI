const STATUS_STYLE = {
  "Partially Matched": "badge-green",
  "Profile Found": "badge-blue",
  "Public Information Available": "badge-blue",
  "URL Valid": "badge-blue",
  "User Confirmation Required": "badge-amber",
  "Possible Mismatch": "badge-red",
  "Verification Unavailable": "badge-slate",
};

function StatusBadge({ status }) {
  const cls = STATUS_STYLE[status] || "badge-slate";
  return <span className={`badge ${cls}`}>{status || "Not Checked"}</span>;
}

export default StatusBadge;
