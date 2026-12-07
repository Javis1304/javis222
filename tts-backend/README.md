# Javis222 Korean Cloud TTS

This service adds natural Korean dialogue audio and Gemini-powered Korean writing feedback to the static GitHub Pages app. It uses Google Cloud Text-to-Speech Chirp 3 HD and Vertex AI Gemini 2.5 Flash. The browser never receives a Google API key or service-account key.

## AI writing review\n\n`POST /api/review` sends a learner's Korean draft to Gemini 2.5 Flash through Vertex AI. It returns a corrected version, explanations in Vietnamese, grammar tips, and a rewritten version kept at Korean 2B level. The backend uses its Cloud Run service identity and Application Default Credentials. No Gemini API key is placed in the browser or repository.\n\nThe Listening page's **Cloud TTS endpoint** setting is shared by both services. Once Cloud Run is deployed, the Writing page's **AI sửa bài** button will use the same base URL.\n\n## Voices
- Female: `ko-KR-Chirp3-HD-Aoede`
- Male: `ko-KR-Chirp3-HD-Charon`

The frontend alternates voices by dialogue speaker. Generated MP3 files are cached in IndexedDB on the learner's device, so replaying the same line does not call Google again. Playback speed is adjusted by the browser audio player.

## Deploy to Google Cloud Run (Seoul)

Prerequisites: Google Cloud project with billing enabled and `gcloud` installed.

```bash
gcloud config set project YOUR_PROJECT_ID
gcloud services enable texttospeech.googleapis.com aiplatform.googleapis.com run.googleapis.com cloudbuild.googleapis.com
gcloud iam service-accounts create javis222-tts
gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
  --member="serviceAccount:javis222-tts@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/cloudtts.user"
gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \\
  --member="serviceAccount:javis222-tts@YOUR_PROJECT_ID.iam.gserviceaccount.com" \\
  --role="roles/aiplatform.user"
gcloud run deploy javis222-tts \
  --source . \
  --region asia-northeast3 \
  --service-account javis222-tts@YOUR_PROJECT_ID.iam.gserviceaccount.com \
  --allow-unauthenticated \
  --set-env-vars ALLOWED_ORIGINS=https://javis1304.github.io
```

After deployment, copy the Cloud Run service URL. Open Javis222 > Listening, paste the URL into **Cloud TTS endpoint**, and press **Lưu**. Do not add a trailing `/api/tts`; enter only the service base URL.

## Security and cost controls
- No API key or service-account JSON is committed to this repository.
- Cloud Run uses its attached service identity and Google Application Default Credentials.
- The server accepts only two fixed Korean voices, up to 700 characters per TTS request, and up to 1,200 characters per writing-review request. It applies basic per-instance IP rate limits and checks the browser Origin.
- Origin checks are not authentication: public endpoints can still be called outside a browser. Before sharing the app publicly, set Cloud Text-to-Speech quotas and Google Cloud budget alerts. For stronger abuse protection, add Firebase Authentication or Cloudflare Turnstile before opening the service broadly.
- The rate limiter is per instance and resets when an instance restarts; it is a lightweight guard, not a billing guarantee.

## Local run
```bash
npm install
gcloud auth application-default login
npm start
```
Then set the frontend endpoint to `http://localhost:8080`. For local browser testing, add `http://localhost:PORT` to `ALLOWED_ORIGINS` only if needed.

## Health check
`GET /health` should return `{"ok":true,"service":"javis222-korean-tts"}`.
