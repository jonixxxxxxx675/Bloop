'use strict';

// One reversible track per cup. The opening is shared by all pending additions.
function createPourTimeline(lidded){
  const layers=new Map();
  let straw=0,removed=0,hold=0;
  function tick(dt,instant){
    const waiting=[...layers.values()].some(p=>p.ms<p.duration);
    const lidTarget=lidded&&layers.has('cream')?1:0;
    if(instant){
      straw=hold=0;
      removed=lidTarget;
      for(const p of layers.values())p.ms=p.duration;
      return false;
    }
    if(waiting||removed!==lidTarget){
      if(lidded){
        const rising=Math.min(dt,(1-straw)*830);
        straw=Math.min(1,straw+rising/830);
        dt-=rising;
        if(straw<.99999)return true;
        straw=1;
        // Move the lifted dome out of view for cream. Only bring it back
        // after cream is removed and the straw has cleared the rim.
        removed=lidTarget?Math.min(1,removed+dt/270):Math.max(0,removed-dt/270);
      }
      if(waiting)hold=lidded?280:90;
      for(const p of layers.values()){
        if(p.pending)break;
        p.ms=Math.min(p.duration,p.ms+dt);
        // Keep the nozzle clear of the stream and give each handful space.
        if(p.ms<p.lead)break;
      }
      return true;
    }
    if(!layers.size)hold=0;
    const pause=Math.min(hold,dt);
    hold-=pause;
    straw=Math.max(0,straw-(dt-pause)/720);
    return straw>0||hold>0;
  }
  return {layers,tick,get open(){return removed>0?1:straw;},
    get straw(){return straw;},get removed(){return removed;}};
}

// The visible floor differs in each photo. Place the new serving in the gaps
// between the existing pearls, leaving foreground fruit and the curved base clear.
function tapiocaBatch(id,[left,right,top,bottom,dl,dr]){
  const beds={
    mango:[[527,1268],[404,1230],[592,1221],[466,1251],[650,1199],[396,1161],[533,1207],
      [458,1185],[676,1110],[588,1154],[505,1141],[420,1108],[553,1091]],
    matcha:[[505,1160],[652,1133],[410,1087],[567,1128],[711,1137],[472,1087],[615,1077],
      [524,1054],[687,1052],[405,1022],[566,1014],[468,1020],[632,995]],
    berry:[[505,1137],[641,1130],[418,1114],[574,1141],[703,1129],[550,1027],[473,1006],
      [672,991],[396,1001],[589,968],[435,955],[530,962],[697,1048]],
    lychee:[[558,1196],[448,1171],[635,1181],[502,1133],[688,1139],[416,1110],[588,1122],
      [651,1080],[476,1074],[546,1056],[408,1034],[605,1023],[510,1004]]
  };
  const lip=({lychee:377,matcha:450,berry:431,mango:446})[id]??top-60;
  const start=[0,72,114,208,269,323,405,451,544,606,652,747,809];
  return start.map((delay,i)=>{
    const r=26+i*5%7;
    const [x,y]=beds[id]?.[i]??[left+dl+43+(right-dr-left-dl-86)*(i*3%7)/6,bottom-40-55*Math.floor(i/7)];
    const side=x<555?-1:1;
    const entry=555+side*(38+i*53%139);
    const flight=355+i*11%31,sink=580+(y-top)*.15+(i*19%82);
    const depth=(i*17%13)/13;
    return {r,delay,entry,x,y,depth,lip,at(ms){
      const age=ms-delay;
      if(age<0)return null;
      const t=Math.min(1,age/flight);
      const wet=age-flight;
      if(wet<0){
        return {x:entry-side*64*(1-t),y:-185+(lip+185)*t*t,wet,land:0};
      }
      // Water drag damps the entry velocity. Roll the last few pixels after contact.
      const u=Math.min(1,wet/sink),land=Math.min(1,Math.max(0,(wet-sink)/205));
      const drift=side*(14+depth*18)*Math.sin(Math.PI*u*1.65)*(1-u);
      const roll=side*(9+depth*11)*(1-land)**2;
      const drop=.82*u+.18*(1-(1-u)**10);
      return {x:entry+(x-entry-roll)*u+drift,
        y:lip+(y-lip)*drop-4*land*(1-land)*(7+5*depth),wet,land};
    }};
  });
}

// Coordinates follow the glass, lid opening and cream in each 1122 × 1402 product photo.
const syncPour=(()=>{
  const glasses={
    cocoa:{mouth:[290,320],liquid:[226,846,435,1170,112,92],milk:[255,190,126]},
    cookie:{mouth:[624,355],liquid:[269,850,529,1270,89,87],milk:[255,224,182]},
    lychee:{mouth:[537,325],liquid:[279,822,427,1190,94,83],milk:[255,222,193]},
    berry:{mouth:[530,335],liquid:[278,846,485,1140,89,91],milk:[255,209,222]},
    mango:{mouth:[536,364],liquid:[272,843,512,1180,84,86],milk:[255,237,196]},
    matcha:{mouth:[518,330],liquid:[275,853,505,1100,76,71],milk:[255,248,203]}
  };
  const time={oat:2250,choc:1640,marshmallow:1370,cookie:1390,tapioca:2250,jelly:1300,mint:900,cream:1440,fruit:1120,mango:1120};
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
    let complete=false;
    return (c,ms)=>{
      if(complete){c.drawImage(map,left,top,right-left,bottom-top);return;}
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
      ctx.putImageData(image,0,0);complete=t===1;
      c.drawImage(map,left,top,right-left,bottom-top);
    };
  }
  function milk(glass){
    const field=milkField(glass),[x,y]=glass.mouth;
    return (c,ms)=>{
      field(c,ms);
      if(ms>=1470)return;
      const cold=glass!==glasses.cocoa;
      const point=x+Math.sin(ms*.012)*(cold?4:11);
      pour(c,point,y,ms,1190);
      if(cold){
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
  // Preserve the photographed condensation in front of the submerged pearls.
  function glassGlints(photo){
    const map=document.createElement('canvas');
    map.width=600;map.height=920;
    const ctx=map.getContext('2d');
    ctx.drawImage(photo,-260,-391,W,H);
    const image=ctx.getImageData(0,0,map.width,map.height),a=image.data;
    for(let i=0;i<a.length;i+=4){
      const light=(a[i]+a[i+1]*2+a[i+2])/4;
      const j=i+1,d=12*map.width;
      const around=(a[j-12]+a[j+12]+a[j-d]+a[j+d])/4;
      a[i+3]*=clamp((light-around-10)/85)*clamp((light-80)/130);
    }
    ctx.putImageData(image,0,0);
    return map;
  }

  function tapioca(glass,key,cup){
    const batch=tapiocaBatch(cup.dataset.base,glass.liquid);
    const glints=glassGlints(cup.querySelector('img'));
    // The lime slices cling to the inner wall. The mint and diced mango are outside.
    const mask=new Path2D();
    mask.rect(0,-headroom,W,H+headroom);
    if(glass===glasses.lychee){
      mask.addPath(new Path2D('M269 515 C377 337 627 658 377 751 Q307 763 269 650Z '+
        'M790 658 C717 571 454 845 677 937 Q748 959 780 912Z'));
    }
    if(glass===glasses.mango){
      mask.addPath(new Path2D('M655 1163 Q685 1125 727 1132 L785 1048 L826 1318 L561 1318 '+
        'L580 1256 L674 1240 L689 1180Z'));
    }
    return (c,ms)=>{
      c.clip(mask,'evenodd');
      for(const p of batch){
        const pos=p.at(ms);
        if(!pos)continue;
        const {x,y,wet,land}=pos,{r,lip,depth}=p;
        const dipped=ease((wet+15)/62);
        // The narrow front lip hides the transition through the drink surface.
        const above=1-ease((y-lip+37)/55);
        const below=ease((y-lip-19)/88);
        const opacity=above+below*(.56+depth*.27+.15*land);
        if(wet>0&&wet<520){
          const t=wet/520;
          c.save();c.globalAlpha=.7*(1-t);
          for(let j=0;j<3;j++){
            const bx=p.entry+(j-1)*23+Math.sin(j*3+t*6)*7;
            const by=lip+74+(1-t)*(50+j*29);
            const s=3+(j+1)*1.6;
            ellipse(c,bx,by,s,s,'#542c1533');
            ellipse(c,bx-1,by-2,s*.84,s*.76,'#fff6');
            ellipse(c,bx-2,by-3,s*.39,s*.27,'#fff');
          }
          c.restore();
        }
        if(!opacity)continue;
        c.save();c.translate(x,y);
        c.globalAlpha=opacity*ease((ms-p.delay)/92);
        const squash=1-.12*Math.sin(Math.PI*land);
        const radius=r*(1+dipped*.07);
        c.scale(radius*(1-.17*dipped*(Math.abs(x-560)/175)**2),radius*squash);
        if(wet>0)shade(c,.04,.16,1.53,1.39,'#26070fe8');
        const g=c.createRadialGradient(-.36,-.45,.02,0,0,1.08);
        const haze=dipped*(1-depth*.67);
        g.addColorStop(0,wet<0?'#614340':'#25141c');g.addColorStop(.31,'#200c12');
        g.addColorStop(.61,'#0c050a');g.addColorStop(.84-.14*haze,'#17080d');
        g.addColorStop(.92-.09*haze,'#321713b3');g.addColorStop(1,'#48271800');
        ellipse(c,0,0,1.1,1.1,g);
        c.globalAlpha*=1-.69*dipped;
        shade(c,.29,.69,.65,.22,'#d39b7e7d');
        c.rotate((depth-.45)*.55);
        ellipse(c,-.34,-.53,.31,.16,'#fff7ef6b');
        ellipse(c,-.44,-.56,.16,.12,'#fffaffef');
        ellipse(c,-.11,-.61,.062,.054,'#fffa');
        c.beginPath();c.arc(0,0,.83,-1.34,-.35);
        c.lineWidth=.039;c.strokeStyle='#fff9';c.stroke();
        c.restore();
        if(below){
          c.save();c.beginPath();c.arc(x,y,r*1.13,0,Math.PI*2);c.clip();
          c.globalAlpha=below;
          const sx=Math.round(x)-38,sy=Math.round(y)-38;
          c.drawImage(glints,sx-260,sy-391,76,76,sx,sy,76,76);
          c.restore();
        }
      }
    };
  }
  function jelly(glass){
    const [left,right,top,bottom,dl,dr]=glass.liquid;
    return (c,ms)=>{
      for(let i=0;i<9;i++){
        const s=(ms-i*43)/715;
        if(s<0)continue;
        const t=clamp(s),r=26+(i*19)%12;
        const endX=mix(left+dl+44,right-dr-44,((i*37)%17)/16);
        const endY=bottom-r-(i%3)*49-160;
        const x=mix(550,endX,ease(t))+(1-t)*Math.sin(i*3.4)*112;
        const y=mix(-120,top,clamp(t/.39)**2)+(endY-top)*ease((t-.39)/.61)-Math.sin(clamp((s-1)*4)*Math.PI)*12;
        c.save();c.globalAlpha=ease(t*7)*(1-.36*ease((t-.33)*6));
        c.translate(x,y);
        c.rotate(i*1.28+t);c.beginPath();c.roundRect(-r,-r,r*2,r*2,9);
        c.fillStyle='#ffaf9f8c';c.fill();c.strokeStyle='#ffdfce';c.lineWidth=3;c.stroke();
        ellipse(c,-r*.6,-r*.51,4,9,'#fffa');
        c.restore();
      }
    };
  }
  const sprites=new Map();
  // Projected x, y and nozzle radius for the 36 Blender extrusion frames.
  const spout=[
    [305,348,66],[237,336,68],[171,331,68],[126,332,67],[110,334,64],[119,336,62],
    [149,343,62],[201,352,64],[268,352,66],[326,338,67],[361,320,65],[371,306,62],
    [354,294,60],[309,281,61],[248,274,63],[192,276,65],[152,277,64],[134,270,62],
    [152,261,59],[200,257,59],[252,254,62],[299,246,64],[334,237,62],[337,229,59],
    [305,213,57],[263,193,58],[221,184,61],[185,187,62],[178,187,59],[194,184,56],
    [221,181,56],[254,168,57],[276,141,51],[282,116,40],[293,92,26],[297,62,12],
    [287,46,0]
  ];
  const pipeMs=1200;
  function whipped(image,cup){
    const id=cup.dataset.base;
    const [center,lip,width]=({
      mango:[563,446,507],berry:[549,431,496],matcha:[559,450,528],
      lychee:[554,377,430],cookie:[556,454,510],cocoa:[536,345,480]
    })[id];
    // Match the glass perspective. The lowest turn tucks behind the near rim.
    const left=center-width/2,foot=lip+53,h=width*.8;
    const scale=width/500;
    const tint=({mango:'#ffab22',matcha:'#91b23e',berry:'#c05586'})[id]||'#efa85d';
    const layer=document.createElement('canvas');
    layer.width=600;layer.height=480;
    const ctx=layer.getContext('2d');
    const light=ctx.createLinearGradient(0,0,0,480);
    light.addColorStop(0,'#fff8e824');light.addColorStop(.52,'#fffbe900');
    light.addColorStop(.82,tint+'12');light.addColorStop(1,tint+'47');
    let cached=-1;
    function frame(n){
      if(n===cached)return;
      ctx.clearRect(0,0,600,480);
      if(n===36)ctx.drawImage(image,0,1152,600,480,0,0,600,480);
      else ctx.drawImage(image,(n-1)%6*240,Math.floor((n-1)/6)*192,240,192,0,0,600,480);
      ctx.save();
      ctx.globalCompositeOperation='source-atop';
      ctx.fillStyle=light;ctx.fillRect(0,0,600,480);
      if(id==='matcha'){
        // Match the fine dusting on the existing matcha folds.
        let seed=783;
        const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
        for(let i=0;i<680;i++){
          const x=random()*600,y=50+random()*422;
          if(Math.sin(x*.018+y*.043)>.35)continue;
          ctx.fillStyle=i%3?'#59600fa8':'#7b842bcc';
          ctx.fillRect(x,y,1+random()*3,1+random()*2);
        }
      }
      ctx.restore();
      cached=n;
    }
    return (c,ms)=>{
      if(!image.naturalWidth)return;
      const t=clamp(ms/pipeMs)*36,n=Math.round(t);
      if(n){
        frame(n);
        c.save();c.beginPath();
        c.moveTo(left,lip+22);c.quadraticCurveTo(center,lip+54,left+width,lip+22);
        c.lineTo(left+width,foot-h);c.lineTo(left,foot-h);c.closePath();c.clip();
        c.globalAlpha=ease(n/8);
        shade(c,center+8,lip+19,width*.48,44,'#4e1f12bf');
        c.globalAlpha=1;
        c.drawImage(layer,left,foot-h,width,h);
        c.restore();
      }
      if(ms>=pipeMs+210)return;
      const i=Math.min(35,Math.floor(t));
      const [x,y,r]=spout[i].map((v,k)=>mix(v,spout[i+1][k],t-i));
      const lift=ease((ms-pipeMs)/210);
      const tongue=Math.max(.08,r/66);
      c.save();
      c.translate(left+x*scale,foot+(y-400)*scale-235*lift);
      c.scale(scale,scale);c.rotate(-.07);
      c.globalAlpha=ease(ms/88)*(1-lift);
      // The fluted strand narrows as pressure is released.
      const paste=c.createLinearGradient(-48*tongue,0,47*tongue,0);
      ['#b79b80','#fff7e2','#e1cbb1','#fffdf8','#ebd6bc','#fff5dc','#ba977d']
        .forEach((col,j)=>paste.addColorStop(j/6,col));
      c.fillStyle=paste;
      c.beginPath();c.moveTo(-32,-76);c.lineTo(-45*tongue,-8);
      c.bezierCurveTo(-47*tongue,3,-23*tongue,26*tongue,0,27*tongue);
      c.quadraticCurveTo(45*tongue,22*tongue,46*tongue,-7);
      c.lineTo(32,-76);c.closePath();c.fill();
      c.translate(0,-70);
      const steel=c.createLinearGradient(-72,0,72,0);
      ['#51443e','#eae5dd','#fff','#aa9f92','#5c5148','#e7e2dc','#675d55']
        .forEach((col,j)=>steel.addColorStop(j/6,col));
      c.fillStyle=steel;
      c.beginPath();c.moveTo(-72,-780);c.lineTo(-72,-137);
      for(let j=0;j<=10;j++)c.lineTo(-36+j*7.2,j%2?-13:0);
      c.lineTo(72,-137);c.lineTo(72,-780);c.closePath();c.fill();
      c.fillStyle='#5044389c';c.fillRect(-73,-138,146,7);
      c.fillStyle='#fff9';c.fillRect(-73,-141,146,3);
      c.restore();
    };
  }

  function garnish(glass,key,cup){
    const art={fruit:'img/blueberry',mango:'img/cube',mint:'img/mint',cream:'toppings/swirl'};
    if(!sprites.has(key)){
      const image=new Image();image.src='./'+art[key]+'.webp';sprites.set(key,image);
    }
    const image=sprites.get(key),short=glass===glasses.lychee;
    const center=glass===glasses.cocoa?536:563;
    const rim=short?374:glass===glasses.cocoa?345:glass===glasses.berry?425:441;
    if(key==='cream')return whipped(image,cup);
    const mint=key==='mint';
    const points=mint?[[-63,-1,136,-1.34],[20,5,129,-.37]]:
      [[137,2,103,.2],[-142,4,91,-.26],[-47,-66,88,-.8],[29,7,99,.75],[83,-85,74,-.41]];
    const onCream=[[-162,-54,85],[138,-63,93],[-61,-109,80],
      [key==='fruit'?58:6,-19,94],[27,-173,73]];
    return (c,ms,creamMs)=>{
      if(!image.naturalWidth)return;
      const rise=mint?0:ease(creamMs/pipeMs);
      points.forEach(([x,y,w,rotation],i)=>{
        x=mix(x,onCream[i][0],rise);
        y=mix(y,onCream[i][1],rise);
        w=mix(w,onCream[i][2],rise);
        const local=ms-100*i;
        const t=clamp(local/505),settle=clamp((local-505)/200);
        if(!t)return;
        const h=w*.92;
        const drop=(rim+175)*(1-t*t)+Math.sin(Math.PI*settle)*18;
        c.save();c.translate(center+x,rim+y);
        if(drop<70){
          c.globalAlpha=ease(1-drop/72);
          shade(c,0,-11,w*.61,w*.22,'#55200fb5');
          shade(c,9,-18,w*.66,w*.4,'#67320b79');
        }
        c.globalAlpha=ease(t*4);
        c.beginPath();c.rect(-w*2,-rim-270,w*4,271+rim);c.clip();
        c.translate((1-t)*x*-.6,-drop-h*.42);c.rotate(rotation+(1-t)*2.1+.19*(1-settle));
        c.drawImage(image,-w*.5,-h*.5,w,h);
        if(!mint&&drop<25){
          c.globalAlpha=ease(1-drop/25);
          shade(c,0,h*.32,w*.43,h*.19,'#66281481');
          shade(c,-w*.22,-h*.26,w*.27,h*.23,'#fff9ef41');
        }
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
const makers={oat:milk,tapioca,jelly,cream:garnish,fruit:garnish,mint:garnish,mango:garnish,cookie:crumbs,choc:crumbs,marshmallow:marshmallows};
  const scenes=new WeakMap();
  const margin=250;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');

  function renderer(cup,glass,id,still){
    const photo=cup.querySelector('img');
    const overlay=cup.querySelector('.tastes');
    const assembly=buildCup(photo,id);
    const track=createPourTimeline(!!assembly),{layers}=track;
    const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
    const gutter=assembly&&!still?margin:0;
    const w=W+gutter*2,h=H+headroom;
    const scale=still?1:Math.max(.43,Math.min(1,cup.clientWidth*devicePixelRatio*1.25/W));
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    canvas.style.width=100*w/W+'%';canvas.style.height=100*h/H+'%';
    canvas.style.left=-100*gutter/W+'%';
    c.scale(canvas.width/w,canvas.height/h);c.translate(gutter,headroom);
    c.imageSmoothingQuality=still?'high':'medium';
    let frame=0,last;
    function paint(){
      const open=track.open;
      c.clearRect(-gutter,-headroom,w,h);
      if(assembly)assembly.base(c,open,track.straw);
      for(const key of Object.keys(makers)){
        const part=layers.get(key);
        if(!part||!part.ms||part.pending)continue;
        c.save();
        if(assembly&&open<1&&key!=='oat'&&key!=='jelly'&&key!=='tapioca'){
          c.translate(200,0);c.clip(assembly.interior);c.translate(-200,0);
        }
        part.draw(c,part.ms,layers.get('cream')?.ms||0);
        if(key==='cream'&&assembly)assembly.front(c,part.ms);
        c.restore();
      }
      if(assembly)assembly.cover(c,open,track.removed);
    }
    function run(now){
      frame=0;
      if(!still&&!cup.isConnected)return;
      const dt=last===undefined?0:Math.min(Math.max(0,now-last),90);
      last=now;
      const running=track.tick(dt,still||motion.matches);
      cup.classList.toggle('pouring',running);
      cup.classList.toggle('unsealed',running&&!!assembly);
      if(!layers.size&&!running){
        cup.classList.remove('assembled');
        overlay.replaceChildren();scenes.delete(cup);return;
      }
      paint();
      if(canvas.parentElement!==overlay)overlay.replaceChildren(canvas);
      cup.classList.toggle('assembled',!!assembly);
      if(running)frame=requestAnimationFrame(run);
      else last=undefined;
    }
    return extras=>{
      let changed=false;
      for(const key of Object.keys(makers)){
        const wanted=extras.includes(key);
        if(wanted===layers.has(key))continue;
        changed=true;
        if(!wanted){layers.delete(key);continue;}
        const lead=({oat:1410,cream:1370,tapioca:1220,jelly:420})[key]??370;
        const part={draw:makers[key](glass,key,cup),ms:0,duration:time[key],lead,pending:false};
        layers.set(key,part);
        const img=sprites.get(key);
        if(img&&!img.complete){
          part.pending=true;
          img.decode().catch(()=>{}).then(()=>{
            part.pending=false;
            if(layers.get(key)===part&&!frame)run(performance.now());
          });
        }
      }
      if(changed&&!frame)run(performance.now());
    };
  }
  return (cup,extras,still=false)=>{
    if(!still&&!cup.isConnected)return;
    const id=cup.dataset.base,glass=glasses[id];
    if(!glass)return;
    let sync=scenes.get(cup);
    if(!sync){
      if(!extras.length)return;
      sync=renderer(cup,glass,id,still);
      scenes.set(cup,sync);
    }
    sync(extras);
  };
})();
