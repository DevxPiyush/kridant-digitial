function setupBrief() {
  const fields = Array.from(document.querySelectorAll("#questions textarea"));
  function countAnswers() {
    const total = fields.filter(field => field.value.trim()).length;
    document.querySelector("#answered").textContent = total + " of " + fields.length + " answered";
  }
  document.querySelector("#questions").addEventListener("input", countAnswers);
  window.addEventListener("pageshow", countAnswers);
  countAnswers();

  document.querySelector("#download").addEventListener("click", () => {
    const lines = ["KRIDANT  /  BRAND BRIEF"];
    document.querySelectorAll(".question-group").forEach(group => {
      lines.push("", group.querySelector("strong").textContent.toUpperCase());
      group.querySelectorAll("textarea").forEach(field => {
        lines.push("", field.labels[0].textContent.trim(), field.value.trim() || "To discuss");
      });
    });
    const link = document.createElement("a");
    link.download = "Kridant-brand-brief.txt";
    link.href = URL.createObjectURL(new Blob([lines.join("\n")], {type: "text/plain;charset=utf-8"}));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
}
