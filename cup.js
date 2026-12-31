'use strict';

// Measured in the 720 px central strip of each 1122 × 1402 product shot.
// The filling, rolled edge, drinking tube and transparent dome move independently.
const buildCup=(()=>{
  const profiles={
    lychee:{
      shell:[354,255,170,377,441],tube:[497,14,62,.27,339],
      filling:'M103 378L132 372Q149 347 200 347L212 317L223 315L215 311Q240 269 315 286Q303 242 335 219Q361 225 366 271Q387 249 416 257L382 304L364 343Q391 286 457 295Q540 297 567 376L601 388',
      neck:'#f3b3a5'
    },
    matcha:{
      shell:[363,295,168,450,511],tube:[587,18,62,.326,375],
      front:'M43 213Q101 196 163 226C230 237 258 238 340 234Q406 227 493 218L550 223L536 248L51 248Z',
      filling:'M75 451Q78 431 113 430Q117 401 152 400Q145 365 199 356Q210 324 247 322Q257 294 299 288L256 241Q304 208 350 264Q336 223 356 210L365 222Q384 200 411 194Q409 230 392 261L409 242Q434 247 464 272L496 318Q580 331 586 390Q610 390 634 449L650 463',
      neck:'#b7c976'
    },
    mango:{
      shell:[364,285,191,446,507],tube:[527,23,73,.306,363],
      front:'M52 230Q87 211 135 212L141 164Q144 157 166 157L199 160L232 188L233 194Q214 200 185 229C248 231 320 257 409 225L398 218L426 186L448 182L493 215L498 229Q516 225 547 238L51 242Z',
      filling:'M84 450L127 432L136 409L191 367L204 374L238 354L248 311L267 307L315 278L364 310L386 286L413 285L466 308L490 334L505 341L530 333L564 371L591 405L612 451',
      neck:'#ffb834'
    },
    berry:{
      shell:[355,276,155,431,491],tube:[517,14,74,.263,363],
      front:'M77 221Q111 194 168 208L241 217C223 170 286 139 324 175Q341 194 333 218Q368 216 409 206Q445 215 508 219L508 225L80 225Z',
      filling:'M93 436Q113 399 155 381Q127 350 180 317Q203 297 231 314Q239 292 285 268L255 244Q271 215 332 237L352 229L361 236Q380 212 407 217L398 248L416 260Q456 251 486 296L515 318L526 355Q562 346 577 390Q584 401 569 426L619 440',
      neck:'#e6abcb'
    },
    cookie:{
      shell:[358,300,166,454,537],tube:[527,16,65,.248,381],
      filling:'M65 469L101 438Q111 403 156 424Q114 304 214 245Q305 196 375 280L394 253L423 280L452 289L476 310L522 333L547 354L565 391L601 412L635 459L653 475',
      neck:'#dbab85'
    }
  };
  const clamp=x=>Math.min(1,Math.max(0,x));
  const ease=x=>clamp(x)**2*(3-2*clamp(x));
  const ellipse=(c,x,y,w,h,fill,edge,width=1)=>{
    c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);
    if(fill){c.fillStyle=fill;c.fill();}
    if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke();}
  };
  function gradient(c,x1,y1,x2,y2,stops){
    const g=c.createLinearGradient(x1,y1,x2,y2);
    for(const [t,col] of stops)g.addColorStop(t,col);
    return g;
  }
  function surface(w,h,paint){
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    paint(canvas.getContext('2d'));
    return canvas;
  }

  // Reuse the actual ribbed plastic edge. Desaturate its transmitted drink colour
  // so the detached rim can reflect its new background.
  function rimTexture(photo,lip,bottom){
    const h=bottom-lip+8;
    return surface(720,h,c=>{
      c.drawImage(photo,-200,4-lip,1122,1402);
      const pixels=c.getImageData(0,0,720,h),a=pixels.data;
      for(let i=0;i<a.length;i+=4){
        if(!a[i+3])continue;
        const l=(a[i]+a[i+1]*2+a[i+2])/4;
        const contrast=Math.abs(a[i+1]-(a[i+9]??a[i+1]));
        const bright=l>=174;
        a[i]=bright?255:74;a[i+1]=bright?253:57;a[i+2]=bright?247:53;
        a[i+3]*=clamp(.06+Math.abs(l-174)*.004+contrast*.003);
      }
      c.putImageData(pixels,0,0);
    });
  }

  function domePath(cx,r,top,lip){
    const path=new Path2D();
    path.moveTo(cx-r,lip);
    path.bezierCurveTo(cx-r*.97,lip-(lip-top)*.57,cx-r*.5,top,cx,top);
    path.bezierCurveTo(cx+r*.5,top,cx+r*.98,lip-(lip-top)*.58,cx+r,lip);
    path.quadraticCurveTo(cx,lip+22,cx-r,lip);
    return path;
  }

  function clearPlastic(profile,arch,edge){
    const [cx,r,top,lip,bottom]=profile.shell;
    const [x,y,w,slope]=profile.tube;
    const h=lip-top,L=cx-r,R=cx+r;
    const holeX=x-(top-y+32)*slope;
    const holeY=top+5+h*(1-Math.sqrt(1-((holeX-cx)/r)**2));
    return surface(720,bottom+12,c=>{
      c.save();c.clip(arch);
      const shine=gradient(c,L,0,R,0,[[0,'#fffdee9c'],[.065,'#fff5'],[.26,'#ffffff0d'],
        [.58,'#ffefe804'],[.81,'#7f635614'],[.94,'#fff8ed45'],[1,'#ffffffe0']]);
      c.fillStyle=shine;c.fillRect(L,top,r*2,h+15);
      const film=gradient(c,cx-r*.83,top+h*.2,cx+r*.82,lip,[
        [0,'#ffffff00'],[.25,'#ffffff17'],[.34,'#ffffff31'],[.35,'#ffffff08'],
        [.6,'#ffffff00'],[.78,'#ffc68d0e'],[1,'#77482625']
      ]);
      c.fillStyle=film;c.fillRect(L,top,r*2,h+15);
      const glare=gradient(c,0,top,0,lip,[[0,'#fffc'],[.42,'#fff8'],[.94,'#fff0']]);
      c.fillStyle=glare;
      c.beginPath();c.moveTo(L+21,lip-26);
      c.quadraticCurveTo(L+38,top+h*.47,cx-r*.37,top+h*.14);
      c.quadraticCurveTo(cx-r*.48,top+h*.36,L+106,lip-h*.31);
      c.quadraticCurveTo(L+76,lip-37,L+69,lip-21);c.fill();
      c.beginPath();c.moveTo(R-58,lip-30);c.quadraticCurveTo(R-64,top+h*.52,cx+r*.59,top+h*.23);
      c.quadraticCurveTo(R-31,top+h*.57,R-30,lip-43);c.fill();
      c.lineWidth=11;c.strokeStyle='#ffffff60';c.stroke(arch);
      c.translate(cx,lip);c.scale(.973,.976);c.translate(-cx,-lip);
      c.strokeStyle='#77584550';c.lineWidth=2;c.stroke(arch);
      c.restore();
      c.strokeStyle='#ffffffce';c.lineWidth=3;c.stroke(arch);
      // Fixed droplets and micro highlights travel with the plastic, not the drink.
      c.save();c.clip(arch);
      let seed=191;
      const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      for(let i=0;i<580;i++){
        const x=L+rand()*2*r,y=top+rand()*h;
        if(Math.abs(x-cx)<r*.68&&i%2)continue;
        const s=.45+rand()**4*4.6;
        ellipse(c,x,y,s,s*.8,'#46333329','#fff9',.6);
        ellipse(c,x-s*.3,y-s*.28,s*.45,s*.32,'#fffe');
      }
      c.restore();
      ellipse(c,holeX,holeY,w*.64,10,'#4e362e33','#fff9',3);
      ellipse(c,holeX,holeY-3,w*.56,7,null,'#462c2d50',2);
      c.drawImage(edge,0,lip-4);
      ellipse(c,cx,lip+7,r+9,9,'#fffcf326','#fff8',3);
      ellipse(c,cx,bottom-9,r+24,8,'#fff8ed22','#fffe',3);
    });
  }

  function tubeTexture(photo,[x,y,w,slope,depth]){
    // Reconstruct the lower, normally submerged length from a clear tube section.
    const a=Math.atan(slope),len=Math.round(depth/Math.cos(a));
    const stem=surface(112,len+40,c=>{
      c.translate(56,24);c.rotate(-a);c.drawImage(photo,-200-x,-y,1122,1402);
    });
    return surface(112,len+40,c=>{
      c.drawImage(stem,0,0,112,150,0,0,112,150);
      c.drawImage(stem,0,105,112,45,0,150,112,len-126);
      const dark=gradient(c,0,len-12,0,len+26,[[0,'#2b0d1400'],[1,'#27081366']]);
      c.globalCompositeOperation='source-atop';c.fillStyle=dark;c.fillRect(0,len-12,112,38);
      c.globalCompositeOperation='source-over';
      ellipse(c,56,len+22,w*.47,4,'#29131185','#fff9',1.8);
      ellipse(c,56,24,w*.45,5,'#180b073d','#fff8',1.7);
    });
  }
  return (photo,id)=>{
    const profile=profiles[id];
    if(!profile)return null;
    const [cx,r,top,lip,bottom]=profile.shell;
    const [x,y,,slope,depth]=profile.tube;
    const neck=profile.neck;
    const arch=domePath(cx,r,top,lip);
    const edge=rimTexture(photo,lip,bottom);
    const lid=clearPlastic(profile,arch,edge);
    const straw=tubeTexture(photo,profile.tube);
    const cream=new Path2D(profile.filling+' L'+(cx+r-19)+' '+(lip+30)+' L'+(cx-r+19)+' '+(lip+30)+' Z');
    const interior=domePath(cx,r-9,top+9,lip-6);
    const garnish=profile.front&&new Path2D(profile.front);
    const filling=surface(720,bottom+4,c=>{
      c.save();c.clip(cream);c.drawImage(photo,-200,0,1122,1402);c.restore();
      c.save();c.clip(interior);
      c.fillStyle='#ffedd423';c.fill(cream);c.restore();
    });
    function motion(open){
      return {lift:ease((open-.4)/.48),slide:ease((open-.54)/.46),
        pull:ease(open/.36),park:ease((open-.33)/.39),
        lower:ease((open-.54)/.36),snap:ease((open-.16)/.23)};
    }
    function base(c,open,strawMotion){
      if(open===0){c.drawImage(photo,0,0,1122,1402);return;}
      const {pull,park,lower}=motion(strawMotion);
      c.save();c.translate(200,0);
      // Cup body, rear lip and the drink surface revealed when the lid pops off.
      const cut=bottom+1;
      c.save();c.beginPath();c.rect(-200,cut,1122,1402-cut);c.clip();
      c.drawImage(photo,-200,0,1122,1402);c.restore();
      const width=r-11;
      c.fillStyle=gradient(c,cx-width,0,cx+width,0,[[0,'#fff9'],[.1,neck],[.57,neck],[.89,neck],[1,'#fff8']]);
      c.fillRect(cx-width,lip+17,width*2,bottom-lip-12);
      c.save();c.beginPath();c.rect(cx-width,lip+17,width*2,bottom-lip-12);c.clip();
      c.globalAlpha=.72;
      c.drawImage(photo,(cx+200-width)*photo.naturalWidth/1122,(bottom+5)*photo.naturalHeight/1402,
        width*2*photo.naturalWidth/1122,(bottom-lip)*photo.naturalHeight/1402,cx-width,lip+17,width*2,bottom-lip);
      c.restore();
      ellipse(c,cx,lip+18,width+4,32,neck,'#fff9',6);
      ellipse(c,cx,lip+15,width-5,25,'#4d190c40','#5a2c2844',3);
      // Withdraw along the tube's axis before swinging it clear of the opening.
      const rise=depth-top+86;
      c.save();
      const along=x+rise*slope*pull;
      c.translate(along+(895-along)*park,y-rise*pull+(rise+23)*lower);
      c.rotate(Math.atan(slope)+.105*lower-.20*park*(1-park));
      c.drawImage(straw,-56,-24);c.restore();
      c.drawImage(filling,0,0);
      // Dissolve the original reflections while the tube begins to move.
      // Clip away the straw so it never leaves a second silhouette.
      if(open<.26){
        c.save();c.clip(arch);
        const guard=new Path2D();
        guard.rect(0,0,720,bottom);
        guard.moveTo(x-54,0);guard.lineTo(x+54,0);
        guard.lineTo(x+54-slope*depth,depth);guard.lineTo(x-54-slope*depth,depth);guard.closePath();
        c.clip(guard,'evenodd');
        c.globalAlpha=1-ease(open/.26);
        c.drawImage(photo,-200,0,1122,1402);c.restore();
      }
      c.restore();
    }
    // Fruit on the near side of the glass cuts into the lowest turn of cream.
    function front(c,ms){
      if(!garnish)return;
      c.save();c.translate(260,210);
      const shift=ease(ms/420)*18;
      c.translate(0,shift);
      c.globalAlpha=ease(ms/240);
      c.fillStyle='#62290d52';c.shadowColor='#492107ad';c.shadowBlur=6;
      c.shadowOffsetY=-1;c.shadowOffsetX=3;
      c.fill(garnish);c.shadowColor='transparent';
      c.clip(garnish);c.drawImage(photo,-260,-210,1122,1402);
      c.restore();
    }
    function cover(c,open,removed){
      const {lift,slide,snap}=motion(open);
      c.save();c.translate(200,0);
      if(open>0){
        c.save();c.beginPath();c.rect(0,lip+13,720,70);c.clip();
        const rim=gradient(c,cx-r,0,cx+r,0,[[0,'#fff9'],[.11,'#fff'],[.28,'#fff6'],
          [.39,'#fffff8ef'],[.78,'#fff7'],[.92,'#fffaef'],[1,'#fff8']]);
        ellipse(c,cx,lip+19,r-9,25,null,'#5625096e',13);
        ellipse(c,cx,lip+15,r-9,25,null,rim,8);
        ellipse(c,cx,lip+20,r-9,26,null,'#fff9',2);c.restore();
      }
      if(removed===1){c.restore();return;}
      const exit=ease(removed);
      c.save();
      c.translate(cx-488*slide-370*exit,lip-14*snap-262*lift+39*slide-96*exit);
      c.rotate(-.53*slide-.09*lift);
      c.scale(1-.21*slide,1-.16*slide);
      c.translate(-cx,-lip);
      c.globalAlpha=(.70+.30*snap)*(1-exit);
      c.drawImage(lid,0,0);
      c.restore();c.restore();
    }
    return {base,cover,front,interior};
  };
})();
