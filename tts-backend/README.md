# Javis222 Korean AI Backend

This backend provides Korean dialogue audio and Gemini-powered Korean writing feedback for the static GitHub Pages app. It uses Google Cloud Text-to-Speech Chirp 3 HD and Vertex AI Gemini 2.5 Flash. No API key or service-account key is exposed to the browser or committed to this repository.

## AI writing review

`POST /api/review` sends a Korean draft to Gemini 2.5 Flash through Vertex AI. It returns an overall comment, corrected Korean, explanations in Vietnamese, grammar tips, and a natural rewrite kept at Korean 2B level. The backend uses its Cloud Run service identity and Application Default Credentials.

The Writing page's **AI sửa bài** button uses the same base URL saved in Listening > **Cloud TTS endpoint**.

## Voices

- Female: `ko-KR-Chirp3-HD-Aoede`
- Male: `ko-KR-Chirp3-HD-Charon`

Generated MP3 files are cached in IndexedDB on the learner's device. Playback speed is adjusted by the browser audio player.

## Deploy to Google Cloud Run (Seoul)

Prerequisites: Google Cloud project, billing enabled, and Cloud Shell or `gcloud`.

Run these commands from the repository's `tts-backend` directory. Replace `YOUR_PROJECT_ID` with the actual project ID.

```bash
gcloud config set project YOUR_PROJECT_ID
gcloud services enable texttospeech.googleapis.com aiplatform.googleapis.com run.googleapis.com cloudbuild.googleapis.com
gcloud iam service-accounts describe javis222-tts@YOUR_PROJECT_ID.iam.gserviceaccount.com >/dev/null 2>&1 || gcloud iam service-accounts create javis222-tts
gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
  --member="serviceAccount:javis222-tts@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/cloudtts.user"
gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
  --member="serviceAccount:javis222-tts@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/aiplatform.user"
gcloud run deploy javis222-tts \
  --source . \
  --region asia-northeast3 \
  --service-account javis222-tts@YOUR_PROJECT_ID.iam.gserviceaccount.com \
  --allow-unauthenticated \
  --set-env-vars ALLOWED_ORIGINS=https://javis1304.github.io
```

After deployment, copy the Cloud Run service URL. Open Javis222 > Listening, paste the URL into **Cloud TTS endpoint**, and press **Lưu**. Enter only the base URL, without `/api/tts`. This one URL enables both TTS and AI Writing.

## Security and cost controls

- Cloud Run uses its attached service identity and Application Default Credentials.
- TTS accepts only two fixed Korean voices and up to 700 characters per request.
- AI review accepts up to 1,200 characters and has a basic per-instance IP rate limit of 12 requests per 10 minutes.
- Origin checks are not authentication. A public endpoint can still be called outside a browser. Set API quotas and budget alerts before use. Budget alerts do not automatically stop charges.
- The in-memory rate limiter is a lightweight guard, not a billing guarantee. Add stronger authentication before sharing the backend widely.

## Local run

```bash
npm install
gcloud auth application-default login
npm start
```

Set the frontend endpoint to `http://localhost:8080` for local testing. Configure `ALLOWED_ORIGINS` if your local page uses a different origin.

## Health check

`GET /health` returns a JSON health status.
