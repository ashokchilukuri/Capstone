import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const region = process.env.AWS_REGION || "ap-south-1";
const name = "playclay_lead_analysis";
const repo = "playclay-lead-analysis";

function aws(args) {
  const result = spawnSync("aws", args, { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || "aws command failed").trim());
  }
  return result.stdout.trim();
}

const account = JSON.parse(aws(["sts", "get-caller-identity"])).Account;
const registry = `${account}.dkr.ecr.${region}.amazonaws.com`;
const image = `${registry}/${repo}:latest`;

const described = spawnSync("aws", ["ecr", "describe-repositories", "--repository-names", repo, "--region", region], { encoding: "utf8" });
if (described.status !== 0) aws(["ecr", "create-repository", "--repository-name", repo, "--region", region]);

const password = aws(["ecr", "get-login-password", "--region", region]);
const login = spawnSync("docker", ["login", "--username", "AWS", "--password-stdin", registry], { input: password, encoding: "utf8" });
if (login.status !== 0) throw new Error(login.stderr || "docker login failed");

const build = spawnSync("docker", ["buildx", "build", "--platform", "linux/arm64", "-t", image, "--push", "."], {
  cwd: fileURLToPath(new URL("..", import.meta.url)),
  stdio: "inherit",
});
if (build.status !== 0) throw new Error("docker build failed");

const roleName = "PlayClayLeadAnalysisAgentCore";
const trust = JSON.stringify({
  Version: "2012-10-17",
  Statement: [{
    Effect: "Allow",
    Principal: { Service: "bedrock-agentcore.amazonaws.com" },
    Action: "sts:AssumeRole",
  }],
});
const existing = spawnSync("aws", ["iam", "get-role", "--role-name", roleName], { encoding: "utf8" });
if (existing.status !== 0) {
  aws(["iam", "create-role", "--role-name", roleName, "--assume-role-policy-document", trust]);
}
const policy = JSON.stringify({
  Version: "2012-10-17",
  Statement: [
    { Effect: "Allow", Action: ["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents"], Resource: "*" },
    { Effect: "Allow", Action: ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"], Resource: "*" },
    { Effect: "Allow", Action: ["ecr:GetAuthorizationToken"], Resource: "*" },
    { Effect: "Allow", Action: ["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer"], Resource: `arn:aws:ecr:${region}:${account}:repository/${repo}` },
  ],
});
aws(["iam", "put-role-policy", "--role-name", roleName, "--policy-name", "runtime", "--policy-document", policy]);
const roleArn = JSON.parse(aws(["iam", "get-role", "--role-name", roleName])).Role.Arn;

const args = [
  "bedrock-agentcore-control", "create-agent-runtime",
  "--region", region,
  "--agent-runtime-name", name,
  "--agent-runtime-artifact", JSON.stringify({ containerConfiguration: { containerUri: image } }),
  "--role-arn", roleArn,
  "--network-configuration", JSON.stringify({ networkMode: "PUBLIC" }),
  "--protocol-configuration", JSON.stringify({ serverProtocol: "HTTP" }),
  "--environment-variables", JSON.stringify({
    FEATURE_FLAG: "true",
    PLAYCLAY_LOGIN_URL: "https://api.devfocal.net/dev/baton/auth/playclay/login/v1",
    PLAYCLAY_LEADS_URL: "https://ycf2a8ddeg.execute-api.ap-south-1.amazonaws.com/dev/playclay/leads",
    PLAYCLAY_ACTIVITY_URL: "https://ycf2a8ddeg.execute-api.ap-south-1.amazonaws.com/dev/playclay/activity",
    ...(process.env.BEDROCK_MODEL_ID ? { BEDROCK_MODEL_ID: process.env.BEDROCK_MODEL_ID } : {}),
  }),
];
if (process.env.COGNITO_DISCOVERY_URL && process.env.COGNITO_CLIENT_ID) {
  args.push("--authorizer-configuration", JSON.stringify({
    customJWTAuthorizer: {
      discoveryUrl: process.env.COGNITO_DISCOVERY_URL,
      allowedClients: [process.env.COGNITO_CLIENT_ID],
    },
  }));
}
const created = JSON.parse(aws(args));

console.log(created.agentRuntimeArn);
