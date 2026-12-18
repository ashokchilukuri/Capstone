import http from "node:http";
import { BedrockAgentCoreClient, InvokeAgentRuntimeCommand } from "@aws-sdk/client-bedrock-agentcore";

const port = Number(process.env.PORT || 8080);
const region = process.env.AWS_REGION || "ap-south-1";
const runtimeArn = process.env.AGENT_RUNTIME_ARN
  || "arn:aws:bedrock-agentcore:ap-south-1:463994100217:runtime/PlayClayLeadAnalysis_default_LeadAnalysis-qxXqrj9qTj";
const runtimeSessionId = "playclay-web-session-000000000001";

const client = new BedrockAgentCoreClient({ region });

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const path = new URL(req.url ?? "/", "http://localhost").pathname;
  if (req.method === "GET" && path === "/health") {
    res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify({ status: "ok" }));
    return;
  }
  if (req.method !== "POST" || path !== "/invocations") {
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ message: "Not found" }));
    return;
  }

  try {
    const payload = await readBody(req);
    const result = await client.send(new InvokeAgentRuntimeCommand({
      agentRuntimeArn: runtimeArn,
      qualifier: "DEFAULT",
      runtimeSessionId,
      contentType: "application/json",
      accept: "application/json",
      payload: payload.length ? payload : Buffer.from("{}"),
    }));
    const body = result.response ? await result.response.transformToString() : "";
    res.writeHead(result.statusCode || 200, {
      "content-type": "application/json",
      "cache-control": "no-store",
    });
    res.end(body);
  } catch (error) {
    const match = /error \((\d+)\)/.exec(error.message || "");
    const status = match ? Number(match[1]) : (error.$metadata?.httpStatusCode || 502);
    const message = status === 401 ? "Invalid email or password" : "Could not reach the deployed agent";
    res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify({ message }));
  }
});

server.listen(port, () => {
  console.log(`Cloud proxy on http://localhost:${port} -> ${runtimeArn}`);
});
