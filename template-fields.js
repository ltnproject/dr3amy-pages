// Guided settings for the templates in dashboard.html.
const templateSettings = {
  minimal: [
    { label: "Page title", target: "Your title here", required: true },
    { label: "Description", target: "Replace this text, then publish.", multiline: true }
  ],
  links: [
    { label: "Name", target: "@yourname", placeholder: "Your name or handle", required: true },
    { label: "Bio", target: "One line about you", multiline: true },
    { label: "Website URL", target: '<a class="link" href="#">Website</a>', url: true, linkText: "Website" },
    { label: "Instagram URL", target: '<a class="link" href="#">Instagram</a>', url: true, linkText: "Instagram" },
    { label: "Twitter / X URL", target: '<a class="link" href="#">Twitter / X</a>', url: true, linkText: "Twitter / X" }
  ],
  portfolio: [
    { label: "Name", target: "Your Name", required: true },
    { label: "Introduction", target: "What you do, in one honest sentence. Add a line about what you're looking for or proud of.", multiline: true },
    ...[["one", "1"], ["two", "2"], ["three", "3"]].flatMap(([word, number]) => [
      { label: "Project " + number + " name", target: "Project " + word },
      { label: "Project " + number + " description", target: '<div class="work"><h3>Project ' + word + '</h3><p>A short description of what it is and your role in it.</p>', project: word, multiline: true }
    ])
  ],
  resume: [
    { label: "Name", target: "Your Name", required: true },
    { label: "Job title and location", target: "Your Title — City, Country" },
    { label: "Current company", target: "Company Name" },
    { label: "Current role dates", target: "2023 — Present" },
    { label: "Experience description", target: "What you did and the impact it had, in one or two lines.", multiline: true },
    { label: "Skills", target: "List a handful of things you're good at, comma separated.", multiline: true }
  ],
  event: [
    { label: "Event name", target: "Event Name", required: true },
    { label: "Date and time", target: "Saturday, some date, 7:00 PM" },
    { label: "Venue", target: "Venue or address" },
    { label: "Description", target: "Add a short line about what to expect or bring.", multiline: true },
    { label: "RSVP URL", target: '<a class="rsvp" href="#">RSVP</a>', url: true, linkText: "RSVP", linkClass: "rsvp" }
  ],
  soon: [
    { label: "Launch title", target: "Something's coming.", required: true },
    { label: "Message", target: "We're building this right now. Leave your email and be the first to know when it's live.", multiline: true }
  ]
};

const templateValues = {};
let activeTemplate = null;

function escapeTemplateText(value) {
  return value.replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function showTemplateFields(key) {
  const panel = document.getElementById("templateSetup");
  const fields = document.getElementById("templateFields");
  const details = document.getElementById("htmlDetails");
  const schema = templateSettings[key];
  activeTemplate = schema ? key : null;
  panel.hidden = !schema;
  details.open = !schema;
  fields.replaceChildren();
  if (!schema) return;

  document.getElementById("templateSetupTitle").textContent = templates[key].label + " settings";
  const values = templateValues[key] ||= {};
  schema.forEach((field, index) => {
    const group = document.createElement("div");
    const label = document.createElement("label");
    const input = document.createElement(field.multiline ? "textarea" : "input");
    input.id = "template-field-" + index;
    if (!field.multiline) input.type = field.url ? "url" : "text";
    input.required = !!field.required;
    input.placeholder = field.placeholder || (field.url ? "https://example.com" : field.label);
    input.value = values[index] || "";
    label.htmlFor = input.id;
    label.textContent = field.label + (field.required ? " *" : "");
    input.addEventListener("input", () => {
      values[index] = input.value;
      updateGuidedTemplate();
    });
    group.append(label, input);
    fields.append(group);
  });
  updateGuidedTemplate();
}

function updateGuidedTemplate() {
  if (!activeTemplate) return;
  const values = templateValues[activeTemplate] || {};
  let html = templates[activeTemplate].html;
  templateSettings[activeTemplate].forEach((field, index) => {
    const value = (values[index] || "").trim();
    if (field.url) {
      let url = "";
      try {
        const parsed = new URL(value);
        if (["https:", "http:"].includes(parsed.protocol)) url = parsed.href;
      } catch {}
      const className = field.linkClass || "link";
      const link = url ? '<a class="' + className + '" href="' + escapeTemplateText(url) + '">' + field.linkText + '</a>' : "";
      html = html.replace(field.target, link);
    } else if (field.project) {
      if (value) {
        const replacement = field.target.replace("A short description of what it is and your role in it.", escapeTemplateText(value));
        const projectName = values[index - 1]?.trim();
        html = html.replace(field.target.replace("Project " + field.project, projectName ? escapeTemplateText(projectName) : "Project " + field.project), replacement);
      }
    } else if (value) {
      html = html.replaceAll(field.target, escapeTemplateText(value));
    }
  });
  document.getElementById("editor").value = html;
}

function validateTemplateFields() {
  if (!activeTemplate) return true;
  for (const input of document.querySelectorAll("#templateFields input, #templateFields textarea")) {
    if (input.type === "url" && input.value && !/^https?:\/\//i.test(input.value.trim())) {
      input.setCustomValidity("Enter a full http or https URL.");
    } else {
      input.setCustomValidity("");
    }
    if (!input.reportValidity()) return false;
  }
  return true;
}
