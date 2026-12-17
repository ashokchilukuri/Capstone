# PlayClay Lead Analysis

Capstone workspace for the Lead Analysis page.

## Documents

- [Intent](specs/lead-analysis/intent.md) — intent v0.3, signed by Ashok (16 December 2026) and Naren (17 December 2026)
- [Business case](specs/lead-analysis/business-case.md)
- [Requirements](specs/lead-analysis/requirements.md)

## Staging agent

`agent/` is the analysis service. `web/` is the Angular app. They stay in separate folders.

The agent reads leads and activities from PlayClay at runtime. This repo does not contain a lead dataset. Amazon Bedrock AgentCore calls `GET /ping` and `POST /invocations` on the container. The Angular app sends the same invocation body. With `runtimeArn` empty, the dev server proxies `/api/invocations` to the local agent. After a runtime is created, put its ARN in `web/src/environments/environment.ts`.

Deploy from `agent/` with `node infra/deploy-agentcore.mjs` once Docker and the AWS CLI are signed in. The default region is `ap-south-1`. Set `BEDROCK_MODEL_ID` before deploying if the written sections should call Bedrock. The runtime still has to allow the Angular origin, and its inbound authorizer has to accept the PlayClay Cognito token, before the browser can call it directly.

The three written sections run on Amazon Bedrock. Set `FEATURE_FLAG=true` to open the app. `GET /health` and `GET /ping` stay available when the flag is off. Accept and Dismiss stay in process memory, so a new runtime session starts with an empty decision log.

Configuration is in `agent/.env.example`.

```bash
cd agent
npm ci
npm test
npm start
```
