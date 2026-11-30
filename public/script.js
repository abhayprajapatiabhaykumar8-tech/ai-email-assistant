const $ = (id) => document.getElementById(id);

// ---- Tabs ----
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    $(btn.dataset.tab).classList.add("active");
    showError("");
  });
});

// ---- Helpers ----
function showError(msg) {
  $("error").textContent = msg;
  $("error").classList.toggle("hidden", !msg);
}
function setLoading(on, button) {
  $("loader").classList.toggle("hidden", !on);
  button.disabled = on;
}
async function post(url, data) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Request failed");
  return json;
}

// ---- Mode badge ----
fetch("/api/health").then((r) => r.json()).then((h) => {
  const b = $("modeBadge");
  b.textContent = h.demoMode ? "Demo mode (add API key)" : `Live • ${h.model}`;
  b.classList.toggle("demo", h.demoMode);
});

// ---- Generate ----
$("genBtn").addEventListener("click", async () => {
  showError("");
  setLoading(true, $("genBtn"));
  try {
    const data = await post("/api/generate", {
      type: $("type").value,
      tone: $("tone").value,
      senderName: $("senderName").value.trim(),
      recipientName: $("recipientName").value.trim(),
      details: $("details").value.trim(),
    });
    $("genSubject").textContent = data.subject;
    $("genBody").textContent = data.body;
    $("genResult").classList.remove("hidden");
  } catch (e) {
    showError(e.message);
  } finally {
    setLoading(false, $("genBtn"));
  }
});

$("copyBtn").addEventListener("click", async () => {
  const text = `Subject: ${$("genSubject").textContent}\n\n${$("genBody").textContent}`;
  await navigator.clipboard.writeText(text);
  $("copyBtn").textContent = "✅ Copied";
  setTimeout(() => ($("copyBtn").textContent = "📋 Copy"), 1500);
});

// ---- Classify ----
$("classBtn").addEventListener("click", async () => {
  showError("");
  setLoading(true, $("classBtn"));
  try {
    const r = await post("/api/classify", { email: $("emailInput").value.trim() });
    $("catChip").textContent = "Category: " + r.category;
    $("catChip").className = "chip" + (r.category === "Spam" ? " spam" : "");
    $("priChip").textContent = "Priority: " + r.priority;
    $("priChip").className = "chip" + (r.priority === "High" ? " high" : "");
    const risk = r.risk || "None";
    if ($("riskChip")) {
      $("riskChip").textContent = (risk === "High" ? "⚠️ " : "") + "Risk: " + risk;
      $("riskChip").className = "chip" + (risk === "High" ? " spam" : "");
    }
    $("confChip").textContent = "Confidence: " + Math.round((r.confidence || 0) * 100) + "%";
    $("classSummary").textContent = r.summary;
    $("classAction").textContent = r.suggestedAction;
    $("classReason").textContent = r.reason;
    $("classResult").classList.remove("hidden");
  } catch (e) {
    showError(e.message);
  } finally {
    setLoading(false, $("classBtn"));
  }
});

// Clear the old result so it never shows an answer for a different email
function clearClassifyResult() {
  $("classResult").classList.add("hidden");
  showError("");
}

// Pasting/typing a new email clears the old result
$("emailInput").addEventListener("input", clearClassifyResult);

// "Load sample" only fills the box. Then click "Classify Email" (same as a pasted email).
$("sampleBtn").addEventListener("click", () => {
  $("emailInput").value =
    "Subject: Congratulations! You WON a free iPhone\n\nDear user, click this link now to claim your free prize. Offer ends in 1 hour! Send your bank details to confirm.";
  clearClassifyResult();
});

// ---- Send generated email to the classifier ----
if ($("toClassifyBtn")) $("toClassifyBtn").addEventListener("click", () => {
  $("emailInput").value = `Subject: ${$("genSubject").textContent}\n\n${$("genBody").textContent}`;
  document.querySelector('[data-tab="classify"]').click();
  $("classBtn").click();
});
