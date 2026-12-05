import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.167.1/build/three.module.js';

const app = document.queryElementById('app');
app.innerHTML = `
  <canvas id="game"></canvas>
  <div id="hud">
    <div><span>Dist</span><b id="distance">0000 m</b></div>
    <div><span>Orbs</span><b id="orbs">0</b></div>
  </div>
  <div id="title"><small>NEON</small><strong>HORIZON</strong></div>
  <div id="start"><b>PRESS SPACE</b><span>TO ENGAGE</span></div>
  <div id="gameover"><strong>INTERCEPTED</strong><span id="final"></span><b>PRESS SPACE</b></div>
`;

const style = document.createElement('style');
style.textContent = `
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; overflow: hidden; background: #050510; font-family: Impact, 'Arial Black', sans-serif; }
  canvas { display: block; width: 100vw; height: 100vh; }
  #hud { position: fixed; top: 24px; left: 28px; right: 28px; display: flex; justify-content: space-between; color: white; pointer-events: none; }
  #hud div { display: grid; font-family: monospace; text-transform: uppercase; }
  #hud span { color: #7fffd4; font-size: 11px; letter-spacing: 4px; }
  #hud b { margin-top: 5px; font-size: 20px; letter-spacing: 2px; text-shadow: 0 0 12px #00ffd5; }
  #title { position: fixed; left: 50%; top: 15%; transform: translate(-50%, -50%) skew(-8deg); color: white; text-align: center; text-shadow: 4px 4px 0 #8a00ff, -3px -2px 0 #00eaff, 0 0 30px white; pointer-events: none; }
  #title small { display: block; font-size: clamp(18px, 3vw, 38px); letter-spacing: 18px; margin-left: 18px; }
  #title strong { display: block; font-size: clamp(42px, 8vw, 110px); line-height: .85; letter-spacing: 3px; }
  #start, #gameover { position: fixed; left: 50%; bottom: 12%; transform: translateX(-50%); display: grid; text-align: center; color: white; text-shadow: 0 0 14px #00ffff; animation: pulse 1s infinite alternate; }
  #start b, #gameover b { font-size: 20px; letter-spacing: 5px; } #start span { color: #ff9de7; font-size: 11px; letter-spacing: 7px; margin-top: 5px; }
  #gameover { display: none; bottom: 28%; color: #ff4c79; text-shadow: 0 0 20px #ff0040; } #gameover strong { font-size: 42px; } #gameover span { margin: 8px 0 16px; }
  @keyframes pulse { to { opacity: .35; } }
`;
document.head.appendChild(style);

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x06051a);
scene.fog = new THREE.FogExp2(0x08051c, 0.018);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 180);
camera.position.set(0, 7, 12);
camera.lookAt(0, 2, -12);

scene.add(new THREE.HemisphereLight(0x77bbff, 0x200018, 2));
const moonLight = new THREE.DirectionalLight(0xff88cc, 3); moonLight.position.set(-8, 20, 10); scene.add(moonLight);

const sun = new THREE.Mesh(new THREE.CircleGeometry(5, 64), new THREE.MeshBasicMaterial({ color: 0xff5cbe, fog: false }));
sun.position.set(0, 10, -72); scene.add(sun);

function gridTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d'); x.fillStyle = '#09051b'; x.fillRect(0, 0, 512, 512);
  x.strokeStyle = '#c400ff'; x.lineWidth = 3;
  for (let i=0;i<=512;i+=32) { x.beginPath(); x.moveTo(i,0); x.lineTo(i,512); x.stroke(); x.beginPath(); x.moveTo(0,i); x.lineTo(512,i); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(3,30); return t;
}
const road = new THREE.Mesh(new THREE.PlaneGeometry(18, 180), new THREE.MeshStandardMaterial({ map:gridTexture(), emissive:0x26004d, emissiveIntensity:.35, roughness:.55 }));
road.rotation.x=-Math.PI/2; road.position.z=-60; scene.add(road);

const ship = new THREE.Group();
const hull = new THREE.Mesh(new THREE.ConeGeometry(1.25, 4.2, 4), new THREE.MeshStandardMaterial({ color:0x11162d, metalness:.85, roughness:.25, emissive:0x101c55, emissiveIntensity:.8 }));
hull.rotation.x=-Math.PI/2; hull.rotation.z=Math.PI/4; ship.add(hull);
const cockpit = new THREE.Mesh(new THREE.SphereGeometry(.55,16,8,0,Math.PI*2,0,Math.PI/2), new THREE.MeshStandardMaterial({color:0x00dfff, emissive:0x00c8ff, emissiveIntensity:2, metalness:.5})); cockpit.scale.set(.9,.4,1.2); cockpit.position.set(0,.35,-.2); ship.add(cockpit);
for (const s of [-1,1]) { const wing=new THREE.Mesh(new THREE.BoxGeometry(2.4,.12,1.7),new THREE.MeshStandardMaterial({color:0x3510a8,emissive:0xff00aa,emissiveIntensity:.7,metalness:.8})); wing.position.set(s*1.15,.05,.15); wing.rotation.z=s*.18; ship.add(wing); }
ship.position.set(0,.8,4); scene.add(ship);

let running=false, over=false, lane=0, targetLane=0, distance=0, orbs=0, speed=.38, velocityY=0, jumping=false;
const obstacles=[], pickups=[];

function makeBarrier(laneIndex,z) {
  const g=new THREE.Group();
  const mat=new THREE.MeshStandardMaterial({color:0x2b0814,emissive:0xff003c,emissiveIntensity:2,metalness:.7,roughness:.25});
  for(const y of [.65,1.7]) { const beam=new THREE.Mesh(new THREE.BoxGeometry(3.4,.28,0.35),mat); beam.position.set(0,y,0); g.add(beam); }
  for(const x of [-1.45,1.45]) { const post=new THREE.Mesh(new THREE.BoxGeometry(.28,2.4,.35),mat); post.position.set(x,1.2,0); g.add(post); }
  g.position.set(laneIndex*4,.1,z); scene.add(g); obstacles.push(g);
}
function makePickup(laneIndex,z) {
  const g=new THREE.Mesh(new THREE.OctahedronGeometry(.48),new THREE.MeshStandardMaterial({color:0x88ffff,emissive:0x00ffff,emissiveIntensity:3,metalness:.8,roughness:.15}));
  g.position.set(laneIndex*4,1.2,z); scene.add(g); pickups.push(g);
}
function reset() {
  obstacles.forEach(o=>scene.remove(o)); pickups.forEach(p=>scene.remove(p)); obstacles.length=0; pickups.length=0;
  lane=targetLane=0; ship.position.set(0,.8,4); ship.rotation.set(0,0,0); distance=0; orbs=0; speed=.38; over=false; running=true;
  document.getElementById('title').style.display='none'; document.getElementById('start').style.display='none'; document.getElementById('gameover').style.display='none';
  for(let z=-25;z>-100;z-=10) { if(Math.random()<.72) makeBarrier(Math.floor(Math.random()*3)-1,z); else makePickup(Math.floor(Math.random()*3)-1,z); }
}
addEventListener('keydown',e=>{
  if(e.code==='Space') { e.prevent(); if(!running) reset(); else if(!jumping) { jumping=true; velocityY=.22; } }
  if(e.code==='ArrowLeft'||e.code==='KeyA') targetLane=Math.max(-1,targetLane-1);
  if(e.code==='ArrowRight'||e.code==='KeyD') targetLane=Math.min(1,targetLane+1);
});

const clock=new THREE.Clock();
function animate(){
  requestAnimationFrame(animate); const dt=Math.min(clock.getDelta(),.033);
  if(running&&!over){
    speed=Math.min(.72,.38+distance/9000); distance+=speed*20*dt; road.material.map.offset.y-=speed*dt*.18;
    lane+=(targetLane-lane)*.14; ship.position.x=lane*4;
    ship.rotation.z=-(targetLane-lane)*.35;
    if(jumping){ ship.position.y+=velocityY; velocityY-=.012; if(ship.position.y<=.8){ship.position.y=.8;velocityY=0;jumping=false;} }
    for(let i=obstacles.length-1;i>=0;i--){ const o=obstacles[i]; o.position.z+=speed*22*dt; if(o.position.z>18){scene.remove(o);obstacles.splice(i,1);makeBarrier(Math.floor(Math.random()*3)-1,-100-Math.random()*25);} else if(o.position.z>2&&o.position.z<5&&Math.abs(o.position.x-ship.position.x)<2.4&&ship.position.y<2.1){endGame();}}
    for(let i=pickups.length-1;i>=0;i--){ const p=pickups[i]; p.position.z+=speed*22*dt; p.rotation.y+=dt*4; if(p.position.z>18){scene.remove(p);pickups.splice(i,1);} else if(p.position.z>2&&p.position.z<5&&Math.abs(p.position.x-ship.position.x)<1.8&&Math.abs(p.position.y-ship.position.y)<1.8){scene.remove(p);pickups.splice(i,1);orbs++;}}
    if(Math.random()<.015) makePickup(Math.floor(Math.random()*3)-1,-95);
  }
  document.getElementById('distance').textContent=Math.floor(distance).toString().padStart(4,'0')+' m'; document.getElementById('orbs').textContent=orbs;
  sun.position.y=10+Math.sin(clock.elapsedTime*.15)*.3;
  renderer.render(scene,camera);
}
function endGame(){ over=true; running=false; document.getElementById('gameover').style.display='grid'; document.getElementById('final').textContent=Math.floor(distance)+' M  •  '+orbs+' ORBS'; }
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
animate();
