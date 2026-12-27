// node serve.js <the copy of the app>   Shows the built app on http://localhost:8099
const http = require('http'), fs = require('fs'), path = require('path');
const built = path.join(process.argv[2], 'dist');
const kinds = { '.js': 'text/javascript', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png' };
http.createServer((ask, answer) => {
  const wanted = path.join(built, path.normalize(decodeURIComponent(ask.url.split('?')[0])));
  let file = ask.url.startsWith('/scene.svg') ? path.join(__dirname, 'scene.svg') : wanted;
  // Every address of the app is one page.
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(built, 'index.html');
  answer.setHeader('content-type', kinds[path.extname(file)] ?? 'application/octet-stream');
  fs.createReadStream(file).pipe(answer);
}).listen(8099, '127.0.0.1');
