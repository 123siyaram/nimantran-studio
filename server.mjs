/**
 * Nimantran Studio — Phase 2 local SaaS prototype.
 * Node.js 22.13+ built-in SQLite. Real local accounts, cookie sessions,
 * per-account invitations, public RSVP, and legacy invitation import.
 * NOT a production deployment: no mail verification, password recovery,
 * billing, consent workflow, distributed throttling, or hosted cloud database.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';

const ROOT=path.dirname(fileURLToPath(import.meta.url));
const DATA=path.resolve(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(ROOT,'data'));
const PORT=Number(process.env.PORT || 3000);
const SESSION_DAYS=14;
fs.mkdirSync(DATA,{recursive:true});
const db=new DatabaseSync(path.join(DATA,'nimantran.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  pass_salt TEXT NOT NULL, pass_hash TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS invitations (
  slug TEXT PRIMARY KEY, owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  legacy_owner_hash TEXT, payload TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS invitations_owner ON invitations(owner_id);
CREATE TABLE IF NOT EXISTS rsvps (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL REFERENCES invitations(slug) ON DELETE CASCADE,
  guest TEXT NOT NULL, attending INTEGER NOT NULL, guests INTEGER NOT NULL,
  note TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS rsvps_invite ON rsvps(slug);
`);
// One-way, non-destructive import of invitations from the old MVP's JSON store.
const oldPath=path.join(DATA,'invitations.json');
if(fs.existsSync(oldPath)){
  try {
    const old=JSON.parse(fs.readFileSync(oldPath,'utf8'));
    const ins=db.prepare('INSERT OR IGNORE INTO invitations(slug,owner_id,legacy_owner_hash,payload,created_at,updated_at) VALUES (?,NULL,?,?,?,?)');
    const insR=db.prepare('INSERT OR IGNORE INTO rsvps(id,slug,guest,attending,guests,note,created_at) VALUES (?,?,?,?,?,?,?)');
    db.exec('BEGIN');
    try{
      for(const [slug,entry] of Object.entries(old)){
        if(!/^[a-f0-9]{10}$/.test(slug) || !entry?.payload)continue;
        ins.run(slug,String(entry.ownerHash||''),JSON.stringify(entry.payload),entry.createdAt||new Date().toISOString(),entry.updatedAt||new Date().toISOString());
        for(const r of (Array.isArray(entry.responses)?entry.responses:[])){
          insR.run(r.id||crypto.randomUUID(),slug,String(r.guest||''),r.attending?1:0,Number(r.guests)||0,String(r.note||''),r.createdAt||new Date().toISOString());
        }
      }
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
  }catch(e){console.error('Legacy migration skipped:',e.message)}
}
const now=()=>new Date().toISOString();
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const scrypt=(password,salt)=>crypto.scryptSync(password,salt,64).toString('hex');
const isObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const clean=(s,max=120)=>String(s??'').trim().slice(0,max);
const safeUrl=(v,max=800)=>{try{const u=new URL(String(v||''));return ['http:','https:'].includes(u.protocol)?u.href.slice(0,max):'';}catch{return ''}};
const legalPhoto=v=>typeof v==='string'&&/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(v)&&v.length<1300000?v:'';
const json=(res,status,body,headers={})=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...headers});res.end(JSON.stringify(body));};
const forbidden=(res,msg='Please sign in to continue.')=>json(res,401,{error:msg});
async function getBody(req){
  if(!req.headers['content-type']?.toLowerCase().startsWith('application/json'))throw new Error('Content-Type must be application/json.');
  let size=0,chunks=[];
  for await(const chunk of req){size+=chunk.length;if(size>2200000)throw new Error('Request exceeds 2.2 MB.');chunks.push(chunk)}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new Error('Invalid JSON.');}
}
function cleanInvite(p){
  if(!isObj(p))throw new Error('Invalid invitation.');
  const ev=Array.isArray(p.events)?p.events.slice(0,10):[];
  return {
    template:['rose','emerald','midnight','garden','train'].includes(p.template)?p.template:'rose',
    groom:clean(p.groom,75),bride:clean(p.bride,75),host:clean(p.host,160),message:clean(p.message,700),
    weddingDate:clean(p.weddingDate,12),weddingTime:clean(p.weddingTime,15),
    venue:clean(p.venue,160),city:clean(p.city,100),maps:safeUrl(p.maps),
    photo:legalPhoto(p.photo),music:safeUrl(p.music),
    events:ev.map(e=>({name:clean(e.name,80),date:clean(e.date,12),time:clean(e.time,20),venue:clean(e.venue,140)}))
  };
}
function cookies(req){return Object.fromEntries((req.headers.cookie||'').split(';').map(part=>{const at=part.indexOf('=');return at<0?['','']:[part.slice(0,at).trim(),part.slice(at+1).trim()]}));}
function auth(req){const token=cookies(req).ns_session;if(!token||!/^[a-f0-9]{64}$/.test(token))return null;
  const found=db.prepare(`SELECT users.id, users.email, users.name FROM users
    JOIN sessions ON users.id=sessions.user_id WHERE sessions.token_hash=? AND sessions.expires_at>?`).get(sha(token),Date.now());
  return found||null;
}
function newSession(res,userId,req){
  const token=crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES (?,?,?)').run(sha(token),userId,Date.now()+SESSION_DAYS*86400000);
  const secure=process.env.COOKIE_SECURE==='true'||Boolean(req.socket.encrypted);
  res.setHeader('Set-Cookie',`ns_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_DAYS*86400}${secure?'; Secure':''}`);
}
function clearSession(res,req){const token=cookies(req).ns_session;if(token)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha(token));res.setHeader('Set-Cookie','ns_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');}
function checkOrigin(req){
  if(!['POST','PUT','PATCH','DELETE'].includes(req.method))return true;
  const origin=req.headers.origin;if(!origin)return true; // non-browser local API clients; SameSite cookie still applies
  try{return new URL(origin).host===req.headers.host;}catch{return false}
}
function findInvite(slug){return db.prepare('SELECT * FROM invitations WHERE slug=?').get(slug)}
function responses(slug){return db.prepare('SELECT id,guest,attending,guests,note,created_at FROM rsvps WHERE slug=? ORDER BY created_at ASC').all(slug).map(r=>({id:r.id,guest:r.guest,attending:!!r.attending,guests:r.guests,note:r.note,createdAt:r.created_at}))}
function owned(req,row){const user=auth(req);return user&&row?.owner_id===user.id;}
function sessionPublic(u){return {id:u.id,name:u.name,email:u.email}}
const visits=new Map(),attempts=new Map();
function hit(map,key,limit,windowMs){const t=Date.now();const obj=map.get(key)||{t,n:0};if(t-obj.t>windowMs){obj.t=t;obj.n=0;}obj.n++;map.set(key,obj);return obj.n>limit;}
function makePage(res){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':'DENY','Content-Security-Policy':"frame-ancestors 'none'"});fs.createReadStream(path.join(ROOT,'index.html')).pipe(res)}
const server=http.createServer(async(req,res)=>{
  try{
    const ip=req.socket.remoteAddress||'local';
    if(hit(visits,ip,300,60000))return json(res,429,{error:'Too many requests. Try again shortly.'});
    const url=new URL(req.url,'http://localhost:'+PORT),p=url.pathname;
    if(!checkOrigin(req))return json(res,403,{error:'Cross-origin action blocked.'});
    if(req.method==='GET'&&(p==='/'||p==='/index.html'))return makePage(res);
    if(req.method==='GET'&&p==='/api/health')return json(res,200,{ok:true,product:'Nimantran Studio Phase 2',storage:'sqlite'});
    if(req.method==='GET'&&p==='/api/auth/me')return json(res,200,{user:auth(req)?sessionPublic(auth(req)):null});
    if(req.method==='POST'&&p==='/api/auth/register'){
      if(hit(attempts,ip+':register',8,15*60000))return json(res,429,{error:'Too many attempts. Try later.'});
      const b=await getBody(req);if(!isObj(b))return json(res,400,{error:'Invalid request.'});
      const email=clean(b.email,254).toLowerCase(),name=clean(b.name,65),pass=String(b.password||'');
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||name.length<2||pass.length<10||pass.length>128)return json(res,400,{error:'Enter your name, a valid email, and a password of at least 10 characters.'});
      if(db.prepare('SELECT id FROM users WHERE email=?').get(email))return json(res,409,{error:'An account with this email already exists.'});
      const id=crypto.randomUUID(),salt=crypto.randomBytes(16).toString('hex');
      db.prepare('INSERT INTO users(id,email,name,pass_salt,pass_hash,created_at) VALUES (?,?,?,?,?,?)').run(id,email,name,salt,scrypt(pass,salt),now());
      newSession(res,id,req);return json(res,201,{user:{id,email,name}});
    }
    if(req.method==='POST'&&p==='/api/auth/login'){
      if(hit(attempts,ip+':login',15,15*60000))return json(res,429,{error:'Too many attempts. Try later.'});
      const b=await getBody(req);if(!isObj(b))return json(res,400,{error:'Invalid request.'});
      const email=clean(b.email,254).toLowerCase(),pass=String(b.password||'');
      const u=db.prepare('SELECT * FROM users WHERE email=?').get(email);
      let valid=false;
      if(u&&pass.length<=128){const a=Buffer.from(scrypt(pass,u.pass_salt),'hex'),c=Buffer.from(u.pass_hash,'hex');valid=a.length===c.length&&crypto.timingSafeEqual(a,c);}
      if(!valid)return json(res,401,{error:'Incorrect email or password.'});
      newSession(res,u.id,req);return json(res,200,{user:sessionPublic(u)});
    }
    if(req.method==='POST'&&p==='/api/auth/logout'){clearSession(res,req);return json(res,200,{ok:true})}
    if(req.method==='GET'&&p==='/api/me/invitations'){
      const user=auth(req);if(!user)return forbidden(res);
      const rows=db.prepare('SELECT slug,payload,created_at,updated_at FROM invitations WHERE owner_id=? ORDER BY created_at DESC').all(user.id);
      return json(res,200,{items:rows.map(r=>({slug:r.slug,invitation:JSON.parse(r.payload),responses:responses(r.slug),createdAt:r.created_at,updatedAt:r.updated_at}))});
    }
    if(req.method==='POST'&&p==='/api/me/claim'){
      const user=auth(req);if(!user)return forbidden(res);
      const b=await getBody(req);const slug=clean(b.slug,15),key=clean(b.key,80);
      const row=findInvite(slug);
      if(!row||row.owner_id||!/^[a-f0-9]{48}$/.test(key)||!/^[a-f0-9]{64}$/.test(row.legacy_owner_hash||''))return json(res,403,{error:'Cannot import this invitation.'});
      const a=Buffer.from(sha(key),'hex'),c=Buffer.from(row.legacy_owner_hash,'hex');
      if(!crypto.timingSafeEqual(a,c))return json(res,403,{error:'Invalid legacy owner key.'});
      db.prepare('UPDATE invitations SET owner_id=?,legacy_owner_hash=NULL,updated_at=? WHERE slug=? AND owner_id IS NULL').run(user.id,now(),slug);
      return json(res,200,{ok:true,slug});
    }
    if(req.method==='POST'&&p==='/api/invitations'){
      const user=auth(req);if(!user)return forbidden(res);
      const payload=cleanInvite(await getBody(req));
      if(!payload.groom||!payload.bride||!payload.weddingDate)return json(res,400,{error:'Both names and wedding date are required.'});
      const slug=crypto.randomBytes(5).toString('hex'),date=now();
      db.prepare('INSERT INTO invitations(slug,owner_id,payload,created_at,updated_at) VALUES (?,?,?,?,?)').run(slug,user.id,JSON.stringify(payload),date,date);
      return json(res,201,{slug,shareUrl:`/?invite=${slug}`});
    }
    const match=p.match(/^\/api\/invitations\/([a-f0-9]{10})(?:\/(responses|rsvp))?$/);
    if(match){
      const [,slug,sub]=match,row=findInvite(slug);
      if(!row)return json(res,404,{error:'Invitation not found.'});
      if(req.method==='GET'&&!sub)return json(res,200,{slug,invitation:JSON.parse(row.payload),createdAt:row.created_at});
      if(req.method==='GET'&&sub==='responses'){
        if(!owned(req,row))return forbidden(res,'Only this invitation’s owner can view replies.');
        return json(res,200,{slug,invitation:JSON.parse(row.payload),responses:responses(slug),createdAt:row.created_at});
      }
      if(req.method==='PUT'&&!sub){
        if(!owned(req,row))return forbidden(res,'Only this invitation’s owner can edit it.');
        const payload=cleanInvite(await getBody(req));
        if(!payload.groom||!payload.bride||!payload.weddingDate)return json(res,400,{error:'Both names and date required.'});
        db.prepare('UPDATE invitations SET payload=?,updated_at=? WHERE slug=?').run(JSON.stringify(payload),now(),slug);
        return json(res,200,{ok:true,slug});
      }
      if(req.method==='POST'&&sub==='rsvp'){
        if(hit(attempts,ip+':rsvp:'+slug,12,10*60000))return json(res,429,{error:'Too many RSVP submissions. Try later.'});
        const b=await getBody(req);if(!isObj(b))return json(res,400,{error:'Invalid response.'});
        const guest=clean(b.guest,90),yes=b.attending===true,guests=yes?Math.max(1,Math.min(20,parseInt(b.guests,10)||1)):0;
        if(guest.length<2)return json(res,400,{error:'Guest name is required.'});
        const count=db.prepare('SELECT COUNT(*) AS n FROM rsvps WHERE slug=?').get(slug).n;
        if(count>=20000)return json(res,409,{error:'RSVP capacity reached.'});
        db.prepare('INSERT INTO rsvps(id,slug,guest,attending,guests,note,created_at) VALUES (?,?,?,?,?,?,?)').run(crypto.randomUUID(),slug,guest,yes?1:0,guests,clean(b.note,350),now());
        return json(res,201,{ok:true,message:'RSVP recorded.'});
      }
    }
    if(p.startsWith('/api/'))return json(res,404,{error:'API endpoint not found.'});
    if(req.method==='GET'&&p==='/favicon.svg'){
      res.writeHead(200,{'Content-Type':'image/svg+xml','X-Content-Type-Options':'nosniff'});
      return res.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#793f53"/><text x="32" y="45" fill="white" font-size="42" font-family="Georgia" text-anchor="middle">N</text></svg>`);
    }
    if(req.method==='GET'&&(!p.includes('.')||p==='/index.html'))return makePage(res);
    return json(res,404,{error:'Not found.'});
  }catch(err){console.error('[API]',err?.message);return json(res,400,{error:err?.message||'Unexpected error.'});}
});
server.listen(PORT,process.env.HOST||'127.0.0.1',()=>console.log(`\nNimantran Studio Phase 2 on port ${PORT}\nStorage: ${DATA}\nDeployment preview ONLY — NOT approved for paying customers\n`));
