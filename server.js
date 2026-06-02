const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");

const PORT = Number(process.env.PORT || 3000);
const TO_EMAIL = process.env.TO_EMAIL || "royjianxue@yahoo.com";
const FROM_EMAIL = process.env.FROM_EMAIL || "Roy Xue CPA <onboarding@resend.dev>";
const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const root = __dirname;

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

function sendJson(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 20000) {
      throw new Error("Request is too large");
    }
  }
  return JSON.parse(body || "{}");
}

function formatSubmission(data) {
  const documents = Array.isArray(data.documents) ? data.documents : [];
  return [
    "Tax Readiness Submission",
    "",
    `Name: ${data.name || ""}`,
    `Email: ${data.email || ""}`,
    `Filing Type: ${data.filingType || ""}`,
    `Number of States: ${data.stateCount || ""}`,
    `Rental / Real Estate: ${data.hasRental ? "Yes" : "No"}`,
    `Stocks / RSU / Crypto / K-1: ${data.hasInvestments ? "Yes" : "No"}`,
    `Needs Planning: ${data.needsPlanning ? "Yes" : "No"}`,
    "",
    `Complexity: ${data.complexity || ""}`,
    `Starter Range: ${data.feeRange || ""}`,
    "",
    "Starter Document List:",
    ...documents.map((item) => `- ${item}`),
    "",
    "Additional Note:",
    data.message || ""
  ].join("\n");
}

async function sendEmail(data) {
  if (!RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  const subject = `Tax Readiness Submission${data.name ? ` - ${data.name}` : ""}`;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: FROM_EMAIL,
      to: [TO_EMAIL],
      reply_to: data.email || undefined,
      subject,
      text: formatSubmission(data)
    })
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Email service failed: ${text}`);
  }
}

async function handleTaxReadiness(request, response) {
  try {
    const data = await readJson(request);
    if (!data.name || !data.email) {
      sendJson(response, 400, { error: "Name and email are required." });
      return;
    }
    await sendEmail(data);
    sendJson(response, 200, { ok: true });
  } catch (error) {
    console.error(error);
    sendJson(response, 500, { error: "Unable to send email." });
  }
}

async function serveStatic(request, response) {
  let route = decodeURIComponent((request.url || "/").split("?")[0]);
  if (route === "/") route = "/index.html";
  const file = path.resolve(path.join(root, route));

  if (!file.startsWith(root)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  try {
    const data = await fs.readFile(file);
    response.writeHead(200, { "Content-Type": contentTypes[path.extname(file)] || "application/octet-stream" });
    response.end(data);
  } catch {
    response.writeHead(404);
    response.end("Not found");
  }
}

const server = http.createServer((request, response) => {
  if (request.method === "POST" && request.url === "/api/tax-readiness") {
    handleTaxReadiness(request, response);
    return;
  }
  serveStatic(request, response);
});

server.listen(PORT, () => {
  console.log(`Roy Xue CPA website listening on http://localhost:${PORT}`);
});
