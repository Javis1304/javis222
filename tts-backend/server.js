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
app.get('/health', (_req,res) => res.json({ok:true, service:'javis222-korean-ai'}));
app.post('/api/review', async (req,res) => {
  const ip=(req.headers['x-forwarded-for']||req.socket.remoteAddress||'unknown').toString().split(',')[0].trim();
  const now=Date.now(),windowMs=10*60*1000;
  const entry=requests.get('review:'+ip)||{start:now,count:0};
  if(now-entry.start>windowMs){entry.start=now;entry.count=0;}
  entry.count++;requests.set('review:'+ip,entry);
  if(entry.count>12)return res.status(429).json({error:'Bạn đã dùng hết lượt sửa thử tạm thời. Hãy thử lại sau 10 phút.'});
  const text=typeof req.body?.text==='string'?req.body.text.trim():'';
  const topic=typeof req.body?.topic==='string'?req.body.topic.slice(0,120):'';
  if(!text||text.length>1200)return res.status(400).json({error:'Bài viết phải có từ 1 đến 1200 ký tự.'});
  try{
    const projectId=await auth.getProjectId();
    const client=await auth.getClient();
    const token=await client.getAccessToken();
    const url='https://aiplatform.googleapis.com/v1/projects/'+projectId+'/locations/global/publishers/google/models/gemini-2.5-flash:generateContent';
    const prompt='Bạn là giáo viên tiếng Hàn cho người học trình độ sơ cấp Korean 2B. Hãy sửa bài viết của học viên theo đề tài: '+topic+'. Yêu cầu: giữ nguyên ý và trải nghiệm thật của người học; không tự bịa chi tiết; ưu tiên ngữ pháp, từ vựng và câu đơn giản trình độ 2B; giải thích bằng tiếng Việt. Trả về JSON hợp lệ với đúng các khóa: overall (nhận xét tiếng Việt ngắn), corrected (bản sửa tiếng Hàn hoàn chỉnh), corrections (mảng tối đa 8 phần tử, mỗi phần tử có original, fixed, reason bằng tiếng Việt), grammarTips (mảng tối đa 4 gợi ý tiếng Việt), rewrite (bản viết lại tự nhiên, vẫn trình độ 2B). Không markdown, không thêm khóa khác. Bài viết:\n'+text;
    const response=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token.token,'Content-Type':'application/json'},body:JSON.stringify({contents:[{role:'user',parts:[{text:prompt}]}],generationConfig:{temperature:0.2,maxOutputTokens:1800,responseMimeType:'application/json'}})});
    const data=await response.json();
    if(!response.ok){console.error('Vertex AI error',response.status,data.error?.message);return res.status(502).json({error:'Gemini chưa phản hồi. Kiểm tra Vertex AI API, quyền service account và billing.'});}
    const output=data.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('')||'';
    const parsed=JSON.parse(output.replace(/^\\s*\\x60{3}(?:json)?/,'').replace(/\\x60{3}\\s*$/,''));
    return res.json(parsed);
  }catch(error){console.error('AI review failed',error.message);return res.status(500).json({error:'Không thể sửa bài lúc này. Kiểm tra cấu hình Vertex AI trên Cloud Run.'});}
});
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
