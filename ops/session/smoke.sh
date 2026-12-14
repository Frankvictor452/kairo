#!/usr/bin/env bash
# Actual image CMD, no external network. Disposable fixture material stays outside the image.
set -euo pipefail
image=${1:?image required}
test "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$image")" = linux/amd64
dir=$(mktemp -d)
volume=$(docker volume create)
id=
cleanup() {
  if [[ -n "$id" ]]; then docker rm -f "$id" >/dev/null; fi
  docker volume rm "$volume" >/dev/null
  rm -rf "$dir"
}
trap cleanup EXIT
openssl req -x509 -nodes -newkey rsa:2048 -days 1 -subj /CN=localhost -addext subjectAltName=IP:127.0.0.1 -keyout "$dir/key" -out "$dir/cert" 2>/dev/null
openssl rand -hex 32 > "$dir/random"
cat > "$dir/fixture.cjs" <<'JS'
const fs = require('node:fs');
const {Wallet}=require('/app/node_modules/ethers');
const wallet=new Wallet('0x'+fs.readFileSync('/fixture/random','utf8').trim());
process.env.SESSION_SPONSOR_KEY=wallet.privateKey;
process.env.SESSION_SPONSOR_ADDRESS=wallet.address;
const answers={eth_chainId:'0xaa36a7',eth_getCode:'0x',eth_getBalance:'0x100000000000000',eth_getTransactionCount:'0x0'};
require('node:https').createServer({key:fs.readFileSync('/fixture/key'),cert:fs.readFileSync('/fixture/cert')},(req,res)=>{
  let body='';
  req.on('data',chunk=>body+=chunk);
  req.on('end',()=>{
    const {method,id}=JSON.parse(body);
    if (!Object.hasOwn(answers,method)) process.exit(2);
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify({jsonrpc:'2.0',id,result:answers[method]}));
  });
}).listen(8443,'127.0.0.1');
JS
for port in 3845 4956; do
  id=$(docker create --network none --mount "type=volume,src=$volume,dst=/data" \
    -e PORT="$port" -e RAILWAY_SERVICE_ID=test -e RAILWAY_VOLUME_MOUNT_PATH=/data \
    -e SESSION_ENGINE=0x1111111111111111111111111111111111111111 \
    -e SESSION_PLAYER=0x2222222222222222222222222222222222222222 \
    -e SESSION_ORIGIN=https://pilot.example.org -e SEPOLIA_RPC_URL=https://127.0.0.1:8443 \
    -e NODE_EXTRA_CA_CERTS=/fixture/cert -e NODE_OPTIONS=--require=/fixture/fixture.cjs "$image")
  docker cp "$dir" "$id:/fixture"
  docker start "$id" >/dev/null
  marker=$(docker exec -i -e NODE_OPTIONS= "$id" node --input-type=module <<'JS'
import assert from 'node:assert/strict';
const url='http://127.0.0.1:'+process.env.PORT;
let health;
for(let i=0;i<60;i++){
  try{health=await (await fetch(url+'/health')).json();break}
  catch{await new Promise(resolve=>setTimeout(resolve,500))}
}
assert.equal(health?.mode,'preflight');
assert.match(health.volumeId,/^[a-f0-9-]{36}$/);
const request=(method,origin=process.env.SESSION_ORIGIN)=>fetch(url+'/session',{method,headers:{origin}});
assert.equal((await request('OPTIONS')).status,204);
assert.equal((await request('OPTIONS','https://other.example.org')).status,403);
assert.equal((await request('POST')).status,503);
console.log(health.volumeId);
JS
  ) || { docker logs "$id"; exit 1; }
  test -n "$marker"
  test "${prior:-$marker}" = "$marker"
  prior=$marker
  echo "Preflight, /health, origin and POST checks passed on PORT=$port"
  docker rm -f "$id" >/dev/null
  id=
done
echo 'Same /data marker after container replacement'
