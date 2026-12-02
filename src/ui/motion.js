/* Motion layer: progress ring, core orb, particles. */
import { $ } from '../store.js';
import { pill } from './navigation.js';

var calm=window.matchMedia('(prefers-reduced-motion:reduce)').matches||document.documentElement.classList.contains('rm'),shown=0,ctw,firstRing=true,prevPct=null;
export function ringUp(p){var run=function(){var f=shown,t0=performance.now();shown=p;cancelAnimationFrame(ctw);var pr=$('pf')||$('rg'),qb=$('qb'),tp=$('tp');if(pr)pr.style.strokeDashoffset=100-p;if(qb)qb.style.width=p+'%';if(tp)tp.style.strokeDashoffset=100-p;
  if(calm){$('pc').textContent=p+'%';return}(function st(t){var k=Math.min(1,(t-t0)/800);$('pc').textContent=Math.round(f+(p-f)*(1-Math.pow(1-k,3)))+'%';if(k<1)ctw=requestAnimationFrame(st)})(t0)};
  if(firstRing){firstRing=false;setTimeout(run,calm?0:1150)}else run()}
export function coreUp(p){var c=$('core');c.style.setProperty('--g',p/100);[].forEach.call(c.querySelectorAll('.rg'),function(r,i){r.classList.toggle('on',i<Math.round(p/100*4))});
  if(p===100&&prevPct!==null&&prevPct<100&&!calm){c.classList.remove('wave');void c.offsetWidth;c.classList.add('wave')}prevPct=p}
export function trailSet(){var q=document.querySelector('.qt'),w=q.clientWidth,h=q.clientHeight,t=$('trail');t.setAttribute('viewBox','0 0 '+w+' '+h);[].forEach.call(t.querySelectorAll('rect'),function(r){r.setAttribute('x',2);r.setAttribute('y',2);r.setAttribute('width',Math.max(0,w-4));r.setAttribute('height',Math.max(0,h-4));r.setAttribute('rx',18);r.setAttribute('pathLength',100)})}
(function(){if(calm)return;var c=$('pt'),x=c.getContext('2d'),P=[],PW,PH,r=0,last=0;function sz(){var d=Math.min(devicePixelRatio||1,1.5);PW=c.width=innerWidth*d;PH=c.height=innerHeight*d}sz();addEventListener('resize',sz);
  for(var i=0;i<22;i++)P.push({x:Math.random(),y:Math.random(),r:.6+Math.random()*1.3,vx:(Math.random()-.5)*.00002,vy:-(.00001+Math.random()*.00003),a:.15+Math.random()*.3,p:Math.random()*6});
  function f(t){r=requestAnimationFrame(f);var dt=Math.min(40,t-(last||t));last=t;x.clearRect(0,0,PW,PH);P.forEach(function(q){q.x+=q.vx*dt;q.y+=q.vy*dt;if(q.y<-.02){q.y=1.02;q.x=Math.random()}if(q.x<0)q.x=1;if(q.x>1)q.x=0;x.beginPath();x.fillStyle='rgba(232,213,168,'+(q.a*(.6+.4*Math.sin(t/2200+q.p)))+')';x.arc(q.x*PW,q.y*PH,q.r*(PW/innerWidth),0,6.283);x.fill()})}
  function go(){if(!r&&!document.hidden){last=0;r=requestAnimationFrame(f)}}function stop(){cancelAnimationFrame(r);r=0}
  document.addEventListener('visibilitychange',function(){document.hidden?stop():go()});go()})();
if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){e.target.classList.toggle('pz',!e.isIntersecting)})});io.observe($('core'));io.observe(document.querySelector('.qt'))}
trailSet();addEventListener('resize',function(){trailSet();pill()});if(document.fonts)document.fonts.ready.then(function(){pill();trailSet()});setTimeout(pill,1200);


/* Header parallax: transform-only, rAF-throttled, paused when hidden or reduced motion. */
(function(){
  var bg=document.querySelector('.hd .bg');if(!bg||calm)return;
  var ticking=false;
  function up(){ticking=false;var y=window.scrollY||0;var px=y*0.12;if(px>42)px=42;bg.style.setProperty('--px',px.toFixed(1)+'px')}
  addEventListener('scroll',function(){if(!ticking){ticking=true;requestAnimationFrame(up)}},{passive:true});
})();
