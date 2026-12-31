'use strict';

// Coordinates follow the glass, lid opening and cream in each 1122 × 1402 product photo.
const syncPour=(()=>{
  const glasses={
    cocoa:{mouth:[290,320],liquid:[226,846,435,1170,112,92],milk:[255,190,126]},
    cookie:{mouth:[534,180],liquid:[269,850,529,1270,89,87],milk:[255,224,182]},
    lychee:{mouth:[534,160],liquid:[279,822,427,1190,94,83],milk:[255,222,193]},
    berry:{mouth:[534,185],liquid:[278,846,485,1140,89,91],milk:[255,209,222]},
    mango:{mouth:[534,190],liquid:[272,843,512,1180,84,86],milk:[255,237,196]},
    matcha:{mouth:[534,176],liquid:[275,853,505,1100,76,71],milk:[255,248,203]}
  };
  const time={oat:2250,choc:1640,marshmallow:1370,cookie:1390,tapioca:1640,jelly:1300,mint:700,cream:600,fruit:900,mango:900};
  const W=1122,H=1402,headroom=235;
  const clamp=x=>Math.max(0,Math.min(x,1));
  const ease=x=>clamp(x)**2*(3-2*clamp(x));
  const mix=(a,b,t)=>a+(b-a)*t;
  function ellipse(c,x,y,rx,ry,fill){
    c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);c.fill();
  }
  function shade(c,x,y,rx,ry,rgba){
    c.save();c.translate(x,y);c.scale(rx,ry);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,rgba);g.addColorStop(1,rgba.slice(0,7)+'00');
    ellipse(c,0,0,1,1,g);c.restore();
  }
  function line(c,path,color,width){
    c.strokeStyle=color;c.lineWidth=width;c.stroke(path);
  }

  // The head accelerates to the surface. The tail narrows and breaks into drops.
  function pour(c,x,y,ms,duration){
    if(ms>duration+280)return;
    const start=-headroom,spread=28;
    const top=mix(start,y,clamp((ms-duration)/200)**2);
    const travel=clamp(ms/220);
    const end=mix(start,y,travel**2);
    const lean=86;
    const midX=x+lean*(y-top)/(y-start);
    const jetX=mix(midX,x,travel);
    const radius=spread*(1-.82*ease((ms-duration+95)/300));
    const wave=5*Math.sin(ms*.017);
    const gradient=c.createLinearGradient(0,start,0,-65);
    gradient.addColorStop(0,'#faebd000');gradient.addColorStop(1,'#faebd0');
    c.save();c.lineCap='round';
    const strands=[[0,2.08,gradient],[.25,1.39,'#ebcfab'],[-.23,1.13,'#fff7e8'],[-.62,.26,'#ffffff'],[.7,.11,'#fff1dd']];
    for(const [offset,width,color] of strands){
      const delta=offset*radius;
      const path=new Path2D();
      path.moveTo(midX+delta,top);
      path.bezierCurveTo(midX+delta+wave,mix(top,end,.27),jetX+delta-wave,mix(top,end,.65),jetX+delta*.73,end);
      let paint=color;
      if(typeof color==='string'){
        paint=c.createLinearGradient(0,start,0,-60);
        paint.addColorStop(0,color+'00');paint.addColorStop(1,color);
      }
      line(c,path,paint,radius*width);
    }
    if(ms<220)ellipse(c,jetX,end,radius,radius*1.3,'#fff4dd');
    if(ms>duration+165){
      c.globalAlpha=1-ease((ms-duration-165)/115);
      ellipse(c,x+3,y-136+clamp((ms-duration-165)/115)**2*130,spread*.46,spread*.61,'#fff4dc');
    }
    c.restore();
  }
  function splash(c,x,y,ms){
    if(ms<=220||ms>=1450)return;
    const power=ease((ms-220)/90)*(1-ease((ms-1150)/300));
    c.save();c.translate(x,y);
    shade(c,0,6,84*power,21*power,'#783612ac');
    ellipse(c,0,0,55*power,11*power,'#ffeed4');
    for(let i=0;i<15;i++){
      const n=(ms-220-i*71)/310;
      if(n<0||n>1)continue;
      const v=i%2?1:-1,r=5+(i*17)%10;
      const dx=v*(24+n*(58+(i*19)%72)),dy=-4*n*(1-n)*(45+(i*41)%96)+n*20;
      c.save();c.translate(dx,dy);c.rotate(v*(n-.5)*2);
      c.globalAlpha=(1-ease((n-.72)/.28))*.97;
      ellipse(c,0,0,r*.78,r*1.07,'#eacda9');
      ellipse(c,-r*.12,-r*.19,r*.65,r*.89,'#fff7e7');
      ellipse(c,-r*.35,-r*.43,r*.2,r*.31,'white');c.restore();
    }
    c.lineCap='round';
    for(const dir of [-1,1]){
      const arm=new Path2D();
      const h=power*(61+Math.sin(ms*.026+dir)*19);
      arm.moveTo(0,0);arm.quadraticCurveTo(dir*40,1,dir*68,-h);
      line(c,arm,'#f3d9b6',18*power);line(c,arm,'#fff8e9',11*power);
    }
    c.restore();
  }

  // Backtrace the mixing front through counter-rotating eddies. Only the liquid
  // is tinted; highlights, condensation, the base and the handle stay in place.
  function milkField(glass){
    const map=document.createElement('canvas'),w=map.width=144,h=map.height=168;
    const ctx=map.getContext('2d'),image=ctx.createImageData(w,h),pixels=image.data;
    const [left,right,top,bottom,dl,dr]=glass.liquid;
    const [r,g,blue]=glass.milk;
    const side=glass===glasses.cocoa ? .20 : .49;
    const cells=[];
    const eddies=[[.34,.62,.34,4.7],[.67,.35,.29,-4.1],[.19,.25,.13,-3.3],[.75,.76,.17,3.8]];
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const v=j/h,x=i/w,idx=(i+j*w)*4;
      const u=(x*(right-left)-dl*v)/(right-left-v*(dl+dr));
      const edge=ease(Math.min(u,1-u)*9)*ease((v-.041*Math.sin(u*Math.PI))*17)*ease((1-v)*6);
      if(!edge)continue;
      pixels[idx]=r;pixels[idx+1]=g;pixels[idx+2]=blue;
      const curl=.017*Math.sin(25*v+u*4)+.007*Math.cos(41*u-21*v)+.003*Math.sin(95*v+u*37);
      let a=u,b=v;
      for(const [cx,cy,radius,spin] of eddies){
        const dx=a-cx,dy=b-cy;
        const angle=spin*Math.exp(-(dx*dx+dy*dy)/(radius*radius));
        a=cx+Math.cos(angle)*dx-Math.sin(angle)*dy;
        b=cy+Math.sin(angle)*dx+Math.cos(angle)*dy;
      }
      cells.push({idx,u,v,edge,curl,a,b});
    }
    return (c,ms)=>{
      const t=clamp((ms-290)/1840);
      if(!t)return;
      const front=1.38*(1-(1-t)**2),swirl=ease(t*1.17);
      const settle=ease((t-.53)/.47);
      for(const {idx,u,v,edge,curl,a,b} of cells){
        const x=u-mix(side,.52,ease(v*1.4));
        const wave=.10*Math.sin(v*9-5*t)+curl;
        const bend=x-wave*swirl;
        const plume=v+Math.abs(bend)*(1.55-1.11*t)+curl*1.7;
        const reach=ease((front-plume)*7);
        const strand=mix(bend,a-.43+.13*Math.sin(b*10-4*t)+curl,swirl);
        const stream=1/(1+strand*strand*53);
        const threads=.5+.5*Math.cos(strand*45+3*Math.sin(b*14+curl*21));
        const density=(.11+.10*settle)+stream*(.49-.36*settle)+threads**3*(.16-.11*settle);
        pixels[idx+3]=255*edge*reach*density;
      }
      ctx.putImageData(image,0,0);
      c.drawImage(map,left,top,right-left,bottom-top);
    };
  }
  function milk(glass){
    const field=milkField(glass),[x,y]=glass.mouth;
    return (c,ms)=>{
      field(c,ms);
      if(ms>=1470)return;
      const lid=glass!==glasses.cocoa;
      const point=x+Math.sin(ms*.012)*(lid?4:11);
      if(lid&&ms>=220){
        const power=ease((ms-220)/85)*(1-ease((ms-1230)/230));
        const inside=new Path2D();
        inside.moveTo(point,y);inside.quadraticCurveTo(point+5,y+46,point-12,y+91);
        c.save();c.globalAlpha=.72*power;
        ellipse(c,x,y,44,9,'#432414a8');
        line(c,inside,'#ead3b1',49);line(c,inside,'#fff6df',32);
        c.restore();
      }
      pour(c,point,y,ms,1190);
      if(lid){
        c.save();c.translate(point,y);c.scale(.65,.62);
        splash(c,0,0,ms);c.restore();
      }else splash(c,point,y,ms);
    };
  }

  // Lay each shaving along the cream's ridges, keeping the lid and straw clear.
  function crumbs(glass,key){
    const dark=key==='cookie',hot=glass===glasses.cocoa;
    let seed=dark?8241:1246;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const flakes=Array.from({length:dark?58:86},(_,i)=>{
      const u=random()*2-1;
      const x=(hot?544:561)+u*(hot?280:222);
      const y=(hot?52+232*Math.abs(u):286+110*Math.abs(u))+
        (hot?232:128)*(1-.68*Math.abs(u))*random()+27;
      const width=(i%5===0?42:19)*(random()+.5);
      const shape=new Path2D();
      shape.moveTo(-.56,0);shape.lineTo(-.31,-.42);shape.lineTo(.18,-.34);
      shape.lineTo(.53,-.06);shape.lineTo(.33,.31);shape.lineTo(-.39,.32);shape.closePath();
      return {x,y,width,shape,ratio:dark ? .96 : .32+random()*.38,angle:random()*Math.PI,
        delay:i*9+random()*85,spin:(random()-.5)*8,drift:(random()-.5)*220,flight:370+random()*135};
    });
    return (c,ms)=>{
      for(const p of flakes){
        const local=ms-p.delay;
        if(local<0)continue;
        const t=clamp(local/p.flight),hit=clamp((local-p.flight)/164);
        const bounce=hit*(1-hit)*p.width*1.35;
        const dy=(headroom+p.y)*(1-t*t)+bounce;
        c.save();c.globalAlpha=ease(t*3)*(hot?1:.87);
        if(dy<36)shade(c,p.x+2,p.y+5,p.width*.84,p.width*.36,'#3a1109a8');
        c.translate(p.x+p.drift*(1-t),p.y-dy);
        c.rotate(p.angle+p.spin*(1-t)+.18*(1-hit));
        c.scale(p.width,p.width*p.ratio*(.7+.3*Math.cos(p.spin*(1-t))));
        c.fillStyle=dark?'#190f0c':'#2b0d06';c.fill(p.shape);
        c.beginPath();c.moveTo(-.56,0);c.lineTo(-.31,-.42);c.lineTo(.18,-.34);
        c.lineTo(.53,-.06);c.quadraticCurveTo(-.02,-.26,-.56,.12);
        c.fillStyle=dark?'#60382a':'#854329';c.fill();
        c.beginPath();c.moveTo(-.36,-.28);c.lineTo(-.18,-.37);c.lineTo(.04,-.3);
        c.strokeStyle=dark?'#bd8769':'#da9462';c.lineWidth=.066;c.stroke();
        c.restore();
      }
    };
  }
  function pearls(glass,key){
    const jelly=key==='jelly',pieces=jelly?9:17;
    const [left,right,top,bottom,dl,dr]=glass.liquid;
    return (c,ms)=>{
      for(let i=0;i<pieces;i++){
        const s=(ms-i*43)/715;
        if(s<0)continue;
        const t=clamp(s),r=26+(i*19)%12;
        const endX=mix(left+dl+44,right-dr-44,((i*37)%17)/16);
        const endY=bottom-r-(i%3)*49-(jelly?160:0);
        const x=mix(550,endX,ease(t))+(1-t)*Math.sin(i*3.4)*112;
        const y=mix(-120,top,clamp(t/.39)**2)+(endY-top)*ease((t-.39)/.61)-Math.sin(clamp((s-1)*4)*Math.PI)*12;
        c.save();c.globalAlpha=ease(t*7)*(1-.22*ease((t-.28)*5));
        c.translate(x,y);
        if(jelly){
          c.rotate(i*1.28+t);c.beginPath();c.roundRect(-r,-r,r*2,r*2,9);
          c.fillStyle='#ffaf9f8c';c.fill();c.strokeStyle='#ffdfce';c.lineWidth=3;c.stroke();
          ellipse(c,-r*.6,-r*.51,4,9,'#fffa');
        }else{
          const g=c.createRadialGradient(-r*.36,-r*.47,2,0,0,r);
          g.addColorStop(0,'#805542');g.addColorStop(.4,'#3e201b');g.addColorStop(.87,'#170b0d');g.addColorStop(1,'#48271b');
          ellipse(c,0,0,r,r*.96,g);ellipse(c,-r*.34,-r*.55,r*.21,r*.1,'#fff9ecdb');
        }
        c.restore();
      }
    };
  }
  const sprites=new Map();
  function garnish(glass,key){
    const art={fruit:'img/blueberry',mango:'img/cube',mint:'img/mint',cream:'toppings/cream'};
    if(!sprites.has(key)){
      const image=new Image();image.src='./'+art[key]+'.webp';sprites.set(key,image);
    }
    const image=sprites.get(key),cream=key==='cream',mint=key==='mint';
    const center=glass===glasses.cocoa?536:563;
    const rim=glass===glasses.lychee?379:glass===glasses.cocoa?345:465;
    const points=cream?[[0,15,374,0]]:mint?[[-66,0,160,-1.47],[12,0,150,-.41]]:
      [[96,0,114,.2],[-135,5,106,-.26],[22,-79,101,-.8],[5,11,117,.75]];
    return (c,ms)=>{
      if(!image.complete||!image.naturalWidth)return;
      points.forEach(([x,y,w,rotation],i)=>{
        const t=clamp((ms-110*i)/520);
        if(!t)return;
        const h=cream?236:w*.89;
        const drop=cream?0:(rim+160)*(1-t*t);
        c.save();c.translate(center+x,rim+y);
        if(t>.92)shade(c,0,-12,w*.6,w*.12,'#63280d79');
        c.globalAlpha=ease(t*4)*.89;
        c.beginPath();c.rect(-w,-rim-260,w*2,260+rim);c.clip();
        c.translate(0,-drop-h*.42);c.rotate(rotation+(cream?0:(1-t)*1.45));
        if(cream){c.translate(0,h/2);c.scale(.65+.35*ease(t),ease(t));c.translate(0,-h/2);}
        c.drawImage(image,-w*.5,-h*.5,w,h);
        c.restore();
      });
    };
  }

  // Each piece has a separate fall, impact and resting angle on the cream.
  const pieces=[
    [438,167,84,-.58,true,-57],[659,164,76,.41,false,50],
    [363,245,88,1.04,false,-64],[739,263,100,-.37,true,56],
    [502,236,78,-.13,true,42],[432,303,95,-.86,false,-73],[650,311,86,.88,false,71]
  ];
  function cushion(pink,seed){
    const capHeight=14+seed%5*4;
    const stamp=document.createElement('canvas');
    stamp.width=stamp.height=144;
    const c=stamp.getContext('2d');
    const side=c.createLinearGradient(13,0,131,0);
    const stops=pink?['#d98d83','#ffc7c3','#ffdad4','#eea2a3','#b2625c']:
      ['#ceb198','#fff6e8','#fffdf6','#e4d7cc','#b99880'];
    stops.forEach((v,i)=>side.addColorStop([0,.17,.42,.8,1][i],v));
    c.beginPath();c.moveTo(15,38);c.bezierCurveTo(14,3,128,3,129,38);
    c.bezierCurveTo(133,56,131,97,125,112);c.bezierCurveTo(117,139,27,138,18,111);
    c.quadraticCurveTo(11,84,15,38);c.fillStyle=side;c.fill();c.clip();
    const low=c.createLinearGradient(0,66,0,136);
    low.addColorStop(0,'#80423200');low.addColorStop(.71,'#84463629');low.addColorStop(1,'#763e26ac');
    c.fillStyle=low;c.fillRect(0,0,144,144);
    const cap=c.createLinearGradient(34,12,105,66);
    cap.addColorStop(0,'#fffdf4');cap.addColorStop(.45,pink?'#ffe2e1':'#fffaf3');
    cap.addColorStop(1,pink?'#ffbfbb':'#ede1d6');
    ellipse(c,71,16+capHeight,55,capHeight,cap);
    shade(c,39,55,33,23,'#ffffff70');
    for(let i=0;i<3200;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      c.fillStyle=i%3?'#7b371811':'#ffffff41';
      c.fillRect(seed%144,(seed>>>16)%144,1.3,1.3);
    }
    return stamp;
  }
  let shapes;
  function marshmallows(glass){
    shapes??=pieces.map((p,i)=>cushion(p[4],i+4));
    return (c,ms)=>pieces.forEach(([x,y,width,turn,,drift],i)=>{
      if(glass!==glasses.cocoa){
        x=556+(x-550)*.79;y=268+y*.43;width*=.76;
        if(glass===glasses.lychee)y-=67;
      }
      const elapsed=ms-i*108;
      if(elapsed<0)return;
      const fall=clamp(elapsed/455),land=clamp((elapsed-455)/250);
      const bounce=4*land*(1-land)*(27+i%3*5);
      const height=(headroom+y)*(1-fall*fall)+bounce;
      const squash=.2*Math.exp(-((elapsed-462)**2)/1200);
      const dx=drift*(1-fall)+drift*.18*(1-land);
      c.save();
      c.globalAlpha=ease((fall-.3)*4);
      if(height<90){
        c.save();c.globalAlpha=.94*ease(1-height/90);
        shade(c,x+dx+6,y+width*.34,width*.72,width*.26,'#723719d9');c.restore();
      }
      if(height<35){
        const rim=y+width*(.43+.03*(i%3));
        c.beginPath();c.moveTo(0,-headroom);c.lineTo(W,-headroom);
        c.lineTo(W,rim-13);c.lineTo(x+65,rim-13);
        c.bezierCurveTo(x+28,rim+1,x-12,rim+10,x-70,rim+10);
        c.lineTo(0,rim+13);c.closePath();c.clip();
      }
      c.translate(x+dx,y-height+width*squash*.32);
      c.rotate(turn+(1-fall)*Math.sign(drift)*2.65+Math.sin(land*Math.PI)*turn*.42);
      c.scale(1+squash,1-squash);
      c.drawImage(shapes[i],-width*.6,-width*.6,width*1.2,width*1.2);
      c.restore();
    });
  }
  const makers={oat:milk,tapioca:pearls,jelly:pearls,cream:garnish,fruit:garnish,mint:garnish,mango:garnish,cookie:crumbs,choc:crumbs,marshmallow:marshmallows};
  function mount(cup,key,still){
    const id=cup.dataset.base||[...cup.classList].find(name=>glasses[name]);
    const glass=glasses[id];
    if(!glass)return;
    const layer=document.createElement('canvas');
    layer.dataset.effect=key;
    const scale=still?1:Math.max(.4,Math.min(1,cup.clientWidth*devicePixelRatio/W));
    layer.width=Math.round(W*scale);
    layer.height=Math.round((H+headroom)*scale);
    const c=layer.getContext('2d');
    if(!c)return;
    c.scale(layer.width/W,layer.height/(H+headroom));c.translate(0,headroom);
    cup.querySelector('.tastes').append(layer);
    const draw=makers[key](glass,key);
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    if(!still&&!motion.matches){
      clearTimeout(cup.focusTimer);
      cup.classList.add('pouring');
      cup.focusUntil=Math.max(cup.focusUntil||0,performance.now()+time[key]+160);
      cup.focusTimer=setTimeout(()=>cup.classList.remove('pouring'),cup.focusUntil-performance.now());
    }
    let start;
    function frame(now){
      if(!still&&!layer.isConnected)return;
      start??=now;
      const ms=still||motion.matches?time[key]:Math.min(now-start,time[key]);
      c.clearRect(0,-headroom,W,H+headroom);
      draw(c,ms);
      if(ms<time[key])requestAnimationFrame(frame);
    }
    const sprite=sprites.get(key);
    if(sprite&&!sprite.complete)sprite.addEventListener('load',()=>frame(performance.now()),{once:true});
    else frame(performance.now());
  }
  return (cup,extras,still=false)=>{
    if(!still&&!cup.isConnected)return;
    for(const key of Object.keys(makers)){
      const layer=cup.querySelector('[data-effect="'+key+'"]');
      const selected=extras.includes(key);
      if(layer&&(still||!selected))layer.remove();
      if(selected&&(still||!layer))mount(cup,key,still);
    }
    if(!extras.some(key=>Object.hasOwn(makers,key)))cup.classList.remove('pouring');
  };
})();
