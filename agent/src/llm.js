import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";

const SUMMARY_LIMIT = 120;
const SECTION_LIMIT = 80;

export function wordCount(text) {
  return String(text ?? "").trim().split(/\s+/).filter(Boolean).length;
}

function statementsOk(statements, ids, limit) {
  if (!Array.isArray(statements) || statements.length === 0) return false;
  const words = wordCount(statements.map((item) => item?.text ?? "").join(" "));
  if (words === 0 || words > limit) return false;
  return statements.every((item) => {
    const text = String(item?.text ?? "").trim();
    const sources = Array.isArray(item?.sources) ? item.sources : [];
    return text && sources.length > 0 && sources.every((id) => ids.has(String(id)));
  });
}

export function interpretModelJson(rawText, profile) {
  const ids = new Set((profile.sources ?? []).map((item) => item.id).filter(Boolean));
  let parsed;
  try {
    const start = rawText.indexOf("{");
    const end = rawText.lastIndexOf("}");
    parsed = JSON.parse(rawText.slice(start, end + 1));
  } catch {
    return { ok: false };
  }
  const summaryOk = statementsOk(parsed.summary, ids, SUMMARY_LIMIT);
  const risksOk = statementsOk(parsed.risks, ids, SECTION_LIMIT);
  const action = parsed.nextBestAction;
  const rationale = Array.isArray(action?.rationale) ? action.rationale : [];
  const actionOk = action?.step && statementsOk(
    [{ text: action.step, sources: action.sources ?? [] }, ...rationale],
    ids,
    SECTION_LIMIT,
  );
  return {
    ok: summaryOk || risksOk || actionOk,
    summary: summaryOk ? parsed.summary : null,
    risks: risksOk ? parsed.risks : null,
    nextBestAction: actionOk ? {
      step: String(action.step).trim(),
      rationale,
      sources: action.sources ?? [],
    } : null,
  };
}

export function promptFor(profile) {
  return [
    "You write three sections for one PlayClay lead analysis.",
    "Use only the computed profile JSON below. Do not add facts that are not in it.",
    "Return JSON only, with this shape:",
    '{"summary":[{"text":"...","sources":["record-id"]}],"risks":[{"text":"...","sources":["record-id"]}],"nextBestAction":{"step":"...","sources":["record-id"],"rationale":[{"text":"...","sources":["record-id"]}]}}',
    "summary is prose sentences, at most 120 words, no bullets or headings.",
    "risks and the next best action together with its rationale are each at most 80 words.",
    "Every statement's sources must be ids from profile.sources.",
    "Risks cover only missing fields and possible duplicates present in the profile.",
    "Next best action is one step.",
    JSON.stringify(profile),
  ].join("\n");
}

export function createBedrockLlm({ client, modelId, timeoutMs = 30000 } = {}) {
  const runtime = client ?? new BedrockRuntimeClient({});
  const model = modelId ?? process.env.BEDROCK_MODEL_ID;
  return async function complete(profile) {
    if (!model) return { ok: false, reason: "unconfigured" };
    const response = await runtime.send(new ConverseCommand({
      modelId: model,
      messages: [{ role: "user", content: [{ text: promptFor(profile) }] }],
    }), { abortSignal: AbortSignal.timeout(timeoutMs) });
    const text = (response.output?.message?.content ?? []).map((part) => part.text ?? "").join("\n");
    return interpretModelJson(text, profile);
  };
}

export const UNAVAILABLE = {
  summary: "Summary unavailable — LLM service unreachable. Computed sections are up to date.",
  risks: "Risks and Gaps unavailable — LLM service unreachable. Computed sections are up to date.",
  nextBestAction: "Next Best Action unavailable — LLM service unreachable. Computed sections are up to date.",
};

export const INSUFFICIENT_SUMMARY = "Insufficient data for summary";
