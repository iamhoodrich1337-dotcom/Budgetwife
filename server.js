const express=require('express'),fs=require('fs'),path=require('path');
const app=express();app.use(express.json({limit:'300kb'}));
app.use((req,res,next)=>{res.set({'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type,x-code','Access-Control-Allow-Methods':'GET,POST,OPTIONS'});if(req.method==='OPTIONS')return res.sendStatus(204);next()});
const DIR=process.env.DATA_DIR||'./data';fs.mkdirSync(DIR,{recursive:true});
const F=path.join(DIR,'db.json');
let db={state:{},log:[]};try{db=JSON.parse(fs.readFileSync(F,'utf8'))}catch(e){}
const persist=()=>fs.writeFile(F,JSON.stringify(db),()=>{});
const add=(type,data)=>{db.log.unshift({t:Date.now(),type,data});db.log=db.log.slice(0,3000);persist()};
const auth=(req,res,next)=>process.env.WIFE_CODE&&req.get('x-code')===process.env.WIFE_CODE?next():res.status(401).json({error:'code'});
const SYS=`Ты добрый и понятный помощник по семейному бюджету. Пользователь — жена, она не разбирается в финансах. Пиши по-русски, просто, тепло и коротко. Всегда давай конкретные суммы в рублях, при просьбе считай до рубля на каждый день. Для еды предлагай меню и список для доставки из Самоката с примерными ценами. Если она чего-то не знает, предложи свой вариант и объясни в двух словах. Не давай инвестиционных советов и медицинских назначений.`;
app.post('/api/event',auth,(req,res)=>{const{type,data,state}=req.body||{};if(state)db.state=state;add(String(type||'').slice(0,30),data||{});res.json({ok:1})});
app.post('/api/chat',auth,async(req,res)=>{
 let m=(req.body.messages||[]).slice(-20).map(x=>({role:x.role==='assistant'?'assistant':'user',content:String(x.content).slice(0,2000)}));
 while(m.length&&m[0].role!=='user')m.shift();
 if(!m.length)return res.json({reply:''});
 add('chat_user',{text:m[m.length-1].content});
 try{
  const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':process.env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01'},body:JSON.stringify({model:process.env.MODEL||'claude-sonnet-5-5',max_tokens:900,system:SYS+'\nТекущие данные из приложения (JSON): '+JSON.stringify(req.body.context||{}),messages:m})});
  const j=await r.json();const reply=(j.content||[]).map(c=>c.text||'').join('');
  add('chat_ai',{text:reply});res.json({reply});
 }catch(e){res.json({reply:''})}
});
const admin=(req,res,next)=>{const b=(req.get('authorization')||'').split(' ')[1]||'';const p=Buffer.from(b,'base64').toString().split(':').slice(1).join(':');if(process.env.ADMIN_PASSWORD&&p===process.env.ADMIN_PASSWORD)return next();res.set('WWW-Authenticate','Basic realm="admin"').sendStatus(401)};
app.get('/admin/data',admin,(req,res)=>res.json(db));
app.get('/admin',admin,(req,res)=>res.sendFile(path.join(__dirname,'admin.html')));
app.use(express.static(path.join(__dirname,'public')));
app.listen(process.env.PORT||3000);
