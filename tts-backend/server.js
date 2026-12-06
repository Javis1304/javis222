const express = require('express');
const {GoogleAuth} = require('google-auth-library');

const app = express();
const PORT = process.env.PORT || 8080;
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'https://javis1304.github.io')
  .split(',').map(x => x.trim()).filter(Boolean);
const auth = new GoogleAuth({scopes: ['https://www.googleapis.com/auth/cloud-platform']});
const VOICES = {
  female: 'ko-KR-Chirp3-HD-Aoede',
  male: 'ko-KR-Chirp3-HD-Charon'
};
const requests = new Map();
app.disable('x-powered-by');
app.use(express.json({limit: '8kb'}));
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.includes(origin)) return res.status(403).json({error:'Origin not allowed'});
  if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.get('/health', (_req,res) => res.json({ok:true, service:'javis222-korean-tts'}));
app.post('/api/tts', async (req,res) => {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').toString().split(',')[0].trim();
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const entry = requests.get(ip) || {start:now,count:0};
  if (now-entry.start > windowMs) { entry.start=now; entry.count=0; }
  entry.count += 1; requests.set(ip,entry);
  if (entry.count > 45) return res.status(429).json({error:'Tạm giới hạn yêu cầu. Hãy thử lại sau 10 phút.'});
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const voice = req.body?.voice;
  if (!text || text.length > 700) return res.status(400).json({error:'Text must contain 1-700 characters.'});
  if (!Object.hasOwn(VOICES, voice)) return res.status(400).json({error:'Unsupported voice.'});
  try {
    const client = await auth.getClient();
    const token = await client.getAccessToken();
    const response = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
      method:'POST',
      headers:{Authorization:'Bearer '+token.token, 'Content-Type':'application/json'},
      body:JSON.stringify({
        input:{text},
        voice:{languageCode:'ko-KR',name:VOICES[voice]},
        audioConfig:{audioEncoding:'MP3'}
      })
    });
    const data = await response.json();
    if (!response.ok) {
      console.error('Cloud TTS API error', response.status, data.error?.message);
      return res.status(502).json({error:'Google Cloud TTS không tạo được audio. Kiểm tra API, quyền service account và quota.'});
    }
    return res.json({audioContent:data.audioContent,voice:VOICES[voice],format:'mp3'});
  } catch (error) {
    console.error('TTS synthesis failed', error.message);
    return res.status(500).json({error:'TTS backend error. Kiểm tra cấu hình Cloud Run.'});
  }
});
app.listen(PORT, () => console.log('Javis222 TTS listening on '+PORT));
