import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd();
http.createServer(async(req,res)=>{try{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]==='/'?'/index.html':req.url.split('?')[0]));if(!file.startsWith(root+path.sep))throw Error();const body=await readFile(file);res.setHeader('Content-Type',({'html':'text/html','js':'text/javascript','css':'text/css','json':'application/json','jpg':'image/jpeg','jpeg':'image/jpeg','png':'image/png','webp':'image/webp'})[file.split('.').pop()]||'application/octet-stream');res.end(body);}catch{res.statusCode=404;res.end('Not found');}}).listen(5173,'127.0.0.1',()=>console.log('Space Battle: http://127.0.0.1:5173'));
