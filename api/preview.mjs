// Local reference only. Serve known files, never proxy API calls or persist authorization.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getAbsoluteFSPath } from 'swagger-ui-dist';
import { parse } from 'yaml';

const yaml = readFileSync(new URL('openapi.yaml', import.meta.url), 'utf8');
const assets = getAbsoluteFSPath();
const pages = new Map([
  ['/', ['text/html', `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>GitXP | API reference</title><link rel="stylesheet" href="/swagger-ui.css">
    <style>body{margin:0}header{padding:18px 5%;background:#101126;color:white;font:16px system-ui}
    header a{color:#ffcc46}.swagger-ui .auth-wrapper,.swagger-ui .authorization__btn{display:none}</style>
    </head><body><header>GitXP · API design preview · Read only &nbsp; <a href="/openapi.yaml">OpenAPI YAML</a></header>
    <main id="swagger-ui"></main><script src="/swagger-ui-bundle.js"></script>
    <script src="/init.js"></script></body></html>`]],
  ['/openapi.yaml', ['application/yaml', yaml]],
  ['/init.js', ['application/javascript', `SwaggerUIBundle({
    spec: ${JSON.stringify(parse(yaml))}, dom_id: '#swagger-ui', validatorUrl: null,
    supportedSubmitMethods: [], filter: true, deepLinking: true, persistAuthorization: false
  });`]],
  ['/swagger-ui.css', ['text/css', readFileSync(join(assets, 'swagger-ui.css'))]],
  ['/swagger-ui-bundle.js', ['application/javascript', readFileSync(join(assets, 'swagger-ui-bundle.js'))]]
]);
createServer((req, res) => {
  const asset = pages.get(req.url);
  if (req.method !== 'GET' || !asset) return res.writeHead(404).end();
  res.writeHead(200, {
    'Content-Type': asset[0] + '; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'"
  });
  res.end(asset[1]);
}).listen(4010, '127.0.0.1', () => console.log('GitXP reference at http://127.0.0.1:4010'));
