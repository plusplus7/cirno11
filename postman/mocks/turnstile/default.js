// Local contract simulation only; contains no real credential and is never deployed.
const http = require('http');
const used = new Set();
http.createServer(async (req, res) => {
 if(req.url !== '/turnstile/v0/siteverify' || req.method !== 'POST'){res.writeHead(501);res.end();return;}
 const chunks=[];for await(const chunk of req)chunks.push(chunk);
 const raw=req.body;
 const body = raw && typeof raw==='object' && !Buffer.isBuffer(raw) ? raw : Object.fromEntries(new URLSearchParams(typeof raw==='string'?raw:Buffer.isBuffer(raw)?raw.toString():Buffer.concat(chunks).toString()));
 const token=body.response;
 res.setHeader('content-type','application/json');
 if(token==='html-error'){res.statusCode=502;res.setHeader('content-type','text/html');res.end('<html>upstream unavailable</html>');return;}
 if(token==='timeout'){setTimeout(()=>res.end('{}'),6000);return;}
 if(token==='bad-host'){res.end(JSON.stringify({success:true,hostname:'evil.example',action:'guestbook-submit'}));return;}
 if(!token||used.has(token)||token==='invalid'){res.end(JSON.stringify({success:false,'error-codes':[used.has(token)?'timeout-or-duplicate':'invalid-input-response']}));return;}
 used.add(token);res.end(JSON.stringify({success:true,hostname:'127.0.0.1',action:'guestbook-submit'}));
}).listen(process.env.PORT);
