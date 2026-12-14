var SeleneFX=(()=>{var At=Object.defineProperty;var Vt=Object.getOwnPropertyDescriptor;var jt=Object.getOwnPropertyNames;var Yt=Object.prototype.hasOwnProperty;var $t=(t,e)=>{for(var o in e)At(t,o,{get:e[o],enumerable:!0})},Xt=(t,e,o,r)=>{if(e&&typeof e=="object"||typeof e=="function")for(let n of jt(e))!Yt.call(t,n)&&n!==o&&At(t,n,{get:()=>e[n],enumerable:!(r=Vt(e,n))||r.enumerable});return t};var Zt=t=>Xt(At({},"__esModule",{value:!0}),t);var Ue={};$t(Ue,{Beam:()=>Mt,OrbView:()=>Tt,createShaderMetal:()=>qt,createSimulatedVoice:()=>yt});function Jt(t,e,o,r){let n=Math.max(1,Math.ceil(r/.008333333333333333)),a=r/n;for(let i=0;i<n;i++){let l=(-o.stiffness*(t.x-e)-o.damping*t.v)/o.mass;t.v+=l*a,t.x+=t.v*a}}function Pt(t){let e=o=>{let r=Math.sin((o+t*101.3)*127.1)*43758.5453;return r-Math.floor(r)};return o=>{let r=Math.floor(o),n=o-r,a=n*n*(3-2*n);return e(r)*(1-a)+e(r+1)*a}}var Ct={idle:0,listening:1,thinking:2,speaking:3},Qt={stiffness:64,damping:16,mass:1},pt=[.16,.6,.3,.5],dt=[.42,.55,.85,.62],Bt=[0,.45,0,.35],W=96,vt=96,te=1.5,Et=.22,ee=.2,ne=.07,oe=4,re=2,ae=.8,Lt=[.6,.45,.3],bt=[{phase:"listening",until:3},{phase:"thinking",until:5},{phase:"speaking",until:8},{phase:"idle",until:9.5}],se=9.5;function B(t){return t<0?0:t>1?1:t}function ie(t){let e=B(t);return e*e*(3-2*e)}function ot(t){return .5+.5*Math.cos(2*Math.PI*t)}function Nt(t,e,o){let r=t.trim().replace("#","");r.length===3&&(r=r[0]+r[0]+r[1]+r[1]+r[2]+r[2]);let n=parseInt(r.slice(0,6),16),a=Number.isFinite(n);e[o]=a?n>>16&255:236,e[o+1]=a?n>>8&255:92,e[o+2]=a?n&255:19}function le(t,e){let o=e==="dark",r={accent:"#C7B8FF",text:o?"#EDEAF6":"#141414"};if(Array.isArray(t)&&t.length>0){let n=a=>t[Math.min(a,t.length-1)]??r.accent;return{key:`custom:${e}:${t.join(",")}`,core:[n(0),n(0),n(2),n(0)],edge:[n(0),n(3),n(1),n(4)],glow:o?1:.6,gain:o?1:1.7}}if(t==="mono"){let n=r.text;return{key:`mono:${e}`,core:[n,n,n,n],edge:[n,n,n,n],glow:o?.8:.45,gain:o?1:1.2}}return o?{key:"ember:dark",core:["#ec5c13","#ff7a2e","#ffd1a1","#ff8a3d"],edge:["#ec5c13","#ff5ea8","#ff8a3d","#ffb36b"],glow:1,gain:1}:{key:"ember:light",core:["#dc4a0c","#e0601c","#ec7d2e","#d4541a"],edge:["#dc4a0c","#d63c86","#d4541a","#e8862f"],glow:.6,gain:1.7}}function ce(t){let e=Ct[t],o=n=>({x:n===e?1:0,v:0}),r=new Float32Array(W+1);for(let n=0;n<=W;n++){let a=n/W*2-1,i=1-a*a;r[n]=i*i}return{w:[o(0),o(1),o(2),o(3)],env:new Float32Array(3),lvl:new Float32Array(3),raw:[0,0,0],clock:0,now:0,inputAt:Number.NEGATIVE_INFINITY,attractT:0,shimmerT:0,lastPhase:null,ys:new Float32Array(W+1),win:r,colors:new Float32Array(24),colorKey:"",voiceListen:yt(11),voiceSpeak:yt(29),analyserNode:null,buf:null,bins:new Int32Array(6),ramp:null,rampData:null}}function he(t,e){let o=e===void 0?0:typeof e=="function"?e():e;Array.isArray(o)?(t.raw[0]=o[0]??0,t.raw[1]=o[1]??0,t.raw[2]=o[2]??0):(t.raw[0]=o,t.raw[1]=o*.8,t.raw[2]=o*.6)}function ue(t,e){if(t.analyserNode!==e){t.analyserNode=e,t.buf=new Uint8Array(e.frequencyBinCount);let r=e.context.sampleRate/e.fftSize,n=e.frequencyBinCount-1,a=(c,g)=>{let d=Math.min(n,Math.max(1,Math.ceil(c/r))),M=Math.min(n+1,Math.max(d+1,Math.floor(g/r)));return[d,M]},[i,l]=a(80,300),[f,m]=a(300,2e3),[y,s]=a(2e3,6e3);t.bins.set([i,l,f,m,y,s])}let o=t.buf;if(o){e.getByteFrequencyData(o);for(let r=0;r<3;r++){let n=t.bins[r*2],a=t.bins[r*2+1],i=0;for(let l=n;l<a;l++)i+=o[l];t.raw[r]=a>n?i/(a-n)/255:0}}}function me(t,e){if(t.colorKey!==e.key){for(let o=0;o<4;o++)Nt(e.core[o],t.colors,o*3),Nt(e.edge[o],t.colors,12+o*3);if(t.colorKey=e.key,!t.ramp){t.ramp=document.createElement("canvas"),t.ramp.width=vt,t.ramp.height=1;let o=t.ramp.getContext("2d");t.rampData=o?o.createImageData(vt,1):null}}}function Ot(t,e,o){if(Number.isNaN(o))return .25+.75*Math.sqrt(t.win[e]);let n=(e/W*2-1-o)/Et;return Math.exp(-n*n)*t.win[e]}function gt(t,e,o,r,n,a,i){t.beginPath();for(let l=0;l<=W;l++){let f=n-e.ys[l]-a*Ot(e,l,i);l===0?t.moveTo(o,f):t.lineTo(o+l*r,f)}for(let l=W;l>=0;l--)t.lineTo(o+l*r,n-e.ys[l]+a*Ot(e,l,i));t.closePath(),t.fill()}function yt(t){let e=Pt(t),o=Pt(t+53),r=[0,0,0],n=-1;return()=>{let a=typeof performance<"u"?performance.now():0;n<0&&(n=a);let i=(a-n)/1e3,l=.5+.5*Math.sin(2*Math.PI*3.1*i+1.7*o(i*.6)),f=B(e(i*.7)*2),m=B(l*l*f);return r[0]=B(m*(.9+.1*o(i*1.9))),r[1]=B(m*(.7+.2*o(i*2.6))),r[2]=B(m*(.45+.2*o(i*3.4))),r}}var Mt=class{constructor(e,o={}){this.host=e;this.raf=0;this.last=0;this.ro=null;let r=o.phase||"idle";this.reach=o.reach??22,this.e=ce(r);let n=typeof matchMedia<"u"&&matchMedia("(prefers-reduced-motion: reduce)").matches;this.L={phase:r,level:o.level,analyser:null,attract:!!o.attract,reduce:n,palette:le(o.palette||"ember",o.tone||"dark"),intensity:o.intensity??1,center:.5,heldLevel:o.heldLevel??.45,attack:70,release:260,threshold:.06,sensitivity:1.4,cssW:0,cssH:this.reach};let a=document.createElement("canvas");a.setAttribute("aria-hidden","true"),a.style.cssText=`position:absolute;left:0;right:0;bottom:0;width:100%;height:${this.reach}px;pointer-events:none;display:block;z-index:2`,getComputedStyle(e).position==="static"&&(e.style.position="relative"),e.appendChild(a),this.canvas=a;let i=()=>{this.L.cssW=e.clientWidth,this.L.cssH=Math.min(this.reach,e.clientHeight||this.reach),a.style.height=this.L.cssH+"px"};i(),typeof ResizeObserver<"u"&&(this.ro=new ResizeObserver(i),this.ro.observe(e));let l=f=>{if(this.raf=requestAnimationFrame(l),document.hidden){this.last=f;return}let m=this.last?Math.min(.05,(f-this.last)/1e3):0;this.last=f,this.frame(m)};this.raf=requestAnimationFrame(l)}setPhase(e){this.L.phase=e}setLevel(e){this.L.level=e}setAnalyser(e){this.L.analyser=e}destroy(){cancelAnimationFrame(this.raf),this.ro?.disconnect(),this.canvas.remove()}frame(e){let o=this.L,r=this.canvas,n=this.e,a=o.reduce?0:e;n.clock+=a,n.now+=e;let i=o.reduce?ae:n.clock,l=o.cssW,f=o.cssH;if(l<=0||f<=0)return;let m=n.now>=n.inputAt&&n.now-n.inputAt<oe,y=o.phase,s=o.level,c=o.analyser;if(o.attract&&!m){if(o.reduce)y="listening";else{n.attractT=(n.attractT+a)%se;let b=bt[0];for(let u=0;u<bt.length;u++)if(n.attractT<bt[u].until){b=bt[u];break}y=b.phase,s=b.phase==="speaking"?n.voiceSpeak:n.voiceListen}c=null}y==="thinking"&&n.lastPhase!=="thinking"&&(n.shimmerT=0),n.lastPhase=y;let g=Ct[y];for(let b=0;b<4;b++){let u=n.w[b];o.reduce?(u.x=b===g?1:0,u.v=0):Jt(u,b===g?1:0,Qt,a)}let d=B(n.w[0].x),M=B(n.w[1].x),h=B(n.w[2].x),p=B(n.w[3].x);o.reduce&&!c?(n.raw[0]=Lt[0],n.raw[1]=Lt[1],n.raw[2]=Lt[2]):c?ue(n,c):he(n,s);let v=.07+.2*p;for(let b=0;b<3;b++){let u=n.raw[b]<o.threshold?0:B(n.raw[b]*o.sensitivity);if(o.reduce)n.env[b]=u,n.lvl[b]=u;else{let S=Math.max(1,u>n.env[b]?o.attack:o.release)/1e3;n.env[b]+=(u-n.env[b])*(1-Math.exp(-e/S)),n.lvl[b]+=(n.env[b]-n.lvl[b])*(1-Math.exp(-e/v))}}let w=n.lvl[0],I=n.lvl[1],x=n.lvl[2],k=B(w*.5+I*.3+x*.2);o.reduce||(n.shimmerT+=a*(.35+.65*h));let A=o.reduce?0:-1.4+2.8*(n.shimmerT/te%1),E=o.reduce?0:Math.sin(2*Math.PI*ee*i),F=d*pt[0]+M*pt[1]+h*pt[2]+p*pt[3],P=d*(dt[0]+.1*E)+M*(dt[1]+Bt[1]*k)+h*dt[2]+p*(dt[3]+Bt[3]*k),H=f*.7,$=.28+.72*k,G=B(o.heldLevel);for(let b=0;b<=W;b++){let u=b/W*2-1,S=Math.sqrt(u*u+.004),L=ne*ot(1.1*S+.55*i)+w*.75*ot(1.1*S+.55*i)+I*.4*ot(2.3*S+.95*i+.18*u)+x*.24*ot(3.8*S+1.5*i-.3*u),R=$*(.22+.5*ot(1.25*S-.62*i)+.12*ot(2.6*S-1.24*i)),D=(u-A)/(Et*1.6),Y=G*(.12+.4*Math.exp(-D*D));n.ys[b]=H*n.win[b]*(M*L+p*R+h*Y)}me(n,o.palette);let U=n.ramp,_=n.rampData;if(!U||!_)return;let N=n.colors,V=0,j=0,Q=0,ht=0,C=0,ut=0;for(let b=0;b<4;b++){let u=B(n.w[b].x);V+=u*N[b*3],j+=u*N[b*3+1],Q+=u*N[b*3+2],ht+=u*N[12+b*3],C+=u*N[12+b*3+1],ut+=u*N[12+b*3+2]}let X=_.data;for(let b=0;b<vt;b++){let u=(b+.5)/vt*2-1,S=u<0?-u:u,L=ie((S-.15)/.75),R=(u-A)/Et,D=h*Math.exp(-R*R),Y=1-S*S,Kt=B(P*o.palette.gain*o.intensity*Y*Math.sqrt(Y)*(1+.55*D)),ft=b*4;X[ft]=V+(ht-V)*L,X[ft+1]=j+(C-j)*L,X[ft+2]=Q+(ut-Q)*L,X[ft+3]=Kt*255}let mt=U.getContext("2d");if(!mt)return;mt.putImageData(_,0,0);let st=Math.min(typeof window<"u"&&window.devicePixelRatio||1,re),tt=Math.max(1,Math.round(l*st)),et=Math.max(1,Math.round(f*st));r.width!==tt&&(r.width=tt),r.height!==et&&(r.height=et);let T=r.getContext("2d");if(!T)return;T.setTransform(tt/l,0,0,et/f,0,0),T.globalCompositeOperation="source-over",T.globalAlpha=1,T.clearRect(0,0,l,f);let q=Math.max(8,F*l),z=Math.min(l-q,Math.max(0,o.center*l-q/2)),Z=q/W,K=f-1,nt=o.palette.glow;T.fillStyle="#fff";for(let b=1;b<=3;b++){let u=b/3;T.globalAlpha=.045*nt,T.beginPath(),T.moveTo(z,K);for(let S=0;S<=W;S++)T.lineTo(z+S*Z,K-n.ys[S]*u);T.lineTo(z+q,K),T.closePath(),T.fill()}T.globalAlpha=.07*nt,gt(T,n,z,Z,K,5.5,Number.NaN),T.globalAlpha=.26*nt,gt(T,n,z,Z,K,2.2,Number.NaN),T.globalAlpha=1,gt(T,n,z,Z,K,.85,Number.NaN),h>.01&&(T.globalAlpha=.5*h,gt(T,n,z,Z,K,1.6,A)),T.globalAlpha=1,T.globalCompositeOperation="source-in",T.imageSmoothingEnabled=!0,T.drawImage(U,z,0,q,f),T.globalCompositeOperation="source-over"}};var O=Math.PI*2,zt=Math.PI*(3-Math.sqrt(5)),ct=(t,e=0,o=1)=>Math.min(o,Math.max(e,t)),it=t=>{let e=ct(t);return e*e*(3-2*e)},fe=t=>{let e=ct(t),o=1.12;return 1+(o+1)*(e-1)**3+o*(e-1)**2},St=t=>{let e=Math.sin(t*127.1+11.7)*43758.5453;return e-Math.floor(e)};function pe(t){return Math.round(ct(26+t*2.7,54,560))}function lt(t,e,o,r,n,a,i=1){let l=e*5;t[l]=o,t[l+1]=r,t[l+2]=n,t[l+3]=a,t[l+4]=i}function J(t,e,o,r,n,a,i,l,f=1){let m=Math.cos(a),y=Math.sin(a),s=o*m+n*y,c=-o*y+n*m,g=Math.cos(i),d=Math.sin(i);lt(t,e,s,r*g-c*d,r*d+c*g,l,f)}function Rt(t,e){let o=1-2*(t+.5)/e,r=Math.sqrt(Math.max(0,1-o*o)),n=t*zt;return{x:Math.cos(n)*r,y:o,z:Math.sin(n)*r}}var de=(t,e,o,{time:r})=>{let n=Math.sqrt((e+.5)/o)*.96,a=e*zt+r*.16,i=Math.sin(n*5.2-r*1.5);J(t,e,Math.cos(a)*n,i*.1,Math.sin(a)*n,0,-1.02,.42+i*.26,.95+i*.2)},be=(t,e,o,{time:r})=>{let n=Rt(e,o),a=Math.sin(n.x*2.7+r*1.7)*.5+Math.sin(n.y*3.1-r*1.35+1.2)*.5+Math.sin(n.z*2.3+r*1.1+n.x*1.6)*.5,i=.8+a*.13;J(t,e,n.x*i,n.y*i,n.z*i,r*.55,.32,.5+a*.32,1+a*.3)},ge=(t,e,o,{time:r})=>{let n=Rt(e,o),a=r*.3,i=Math.atan2(n.x,n.z)+a,f=((r*2.1-i)%O+O)%O,m=O-f,s=(m<.25?it(1-m/.25):it(1-f/1.5)**1.5)*Math.min(1,Math.hypot(n.x,n.z)*1.6),c=.84+s*.1;J(t,e,n.x*c,n.y*c,n.z*c,a,.36,.16+s*.84,.82+s*.73)},xt=7,ve=(t,e,o,{time:r})=>{let n=Math.max(6,Math.floor(o/xt)),a=Math.min(xt-1,Math.floor(e/n)),i=(e-a*n+.5)/n,l=i*O,f=.74-a/(xt-1)*1.48,m=Math.sin(l*5+a*2.4)+Math.sin(l*3-a*1.7)<-.95,y=r*1.25%xt,s=Math.floor(y)===a,c=y-a,g=s&&i<c?1:.3,d=!s&&c>0&&c<2?(1-c/2)*.4:0,M=.74,h=r*.32*(a%2?1:-1)*.5+r*.18;J(t,e,Math.sin(l)*M,f,Math.cos(l)*M,h,.2,m?0:ct(g+d),s&&i<c?1.25:.95)},ye=(t,e,o,{time:r})=>{let n=r*.5%1.3,a=n>1?1-(n-1)/.3:1,i=e%5<3,l,f;if(i){let M=Math.floor(e/5)*3+e%5,h=Math.ceil(o*3/5);l=Math.floor(M/2)/Math.max(1,Math.ceil(h/2)-1),f=M%2?1:-1}else{let M=Math.floor(e/5)*2+e%5-3,h=Math.ceil(o*2/5),p=Math.max(5,Math.min(11,Math.round(h/5))),v=Math.max(1,Math.ceil(h/p));l=(Math.floor(M/v)+.5)/p,f=(M%v+1)/(v+1)*2-1}let m=n-l,y=l*Math.PI*2.5+r*1.15,s=m>=0?Math.max(0,1-m/.16):0,c=(.52+s*.08)*f,g=i?.46:.24,d=m<0?.07:.07+(g+s*(.9-g))*Math.max(.1,a);lt(t,e,Math.sin(y)*c,.88-l*1.76,Math.cos(y)*c,d,(i?1:.8)+s*.6)},Me=(t,e,o,{time:r})=>{let n=e%6,a=Math.max(1,Math.floor(o/6)),i=Math.floor(e/6),l=Math.max(2,Math.round(Math.sqrt(a))),f=i%l,m=Math.floor(i/l),y=m>=l,s=.58,c=k=>-s+2*s*(k+.5)/l,g=c(f),d=c(Math.min(m,l-1)),M=n===0?[s,g,d]:n===1?[-s,g,d]:n===2?[g,s,d]:n===3?[g,-s,d]:n===4?[g,d,s]:[g,d,-s],h=r/.95,p=Math.floor(h),v=(p*2+Math.floor(p/3))%3,w=(p*5+1)%3,I=-s-.001+w*2*s/3,x=M[v]>=I&&M[v]<=I+2*s/3+.002;if(x){let k=fe(ct((h-p)/.72))*(Math.PI/2)*(p%2?-1:1),A=(v+1)%3,E=(v+2)%3,F=M[A],P=M[E];M[A]=F*Math.cos(k)-P*Math.sin(k),M[E]=F*Math.sin(k)+P*Math.cos(k)}J(t,e,M[0],M[1],M[2],.65+r*.32,.5,y?0:x?1:.42,x?1.15:.95)},wt=9,xe=(t,e,o,{time:r,level:n})=>{let a=e%wt,i=Math.max(1,Math.ceil(o/wt)),l=Math.floor(e/wt)/i,f=a/(wt-1),m=Math.sin(Math.PI*(.12+f*.76)),y=.5+.5*Math.sin(r*7.3+a*1.9)*Math.cos(r*4.1-a*.8),s=n*(.35+.65*y),c=m*(.4+.52*s),g=l*O+r*(.5+a*.05)*(a%2?-1:1);J(t,e,Math.sin(g)*c,.78-f*1.56,Math.cos(g)*c,0,.42,.35+s*.65,.9+s*.5)},we=(t,e,o,{time:r})=>{let a=(e+.5)/o*O,i=St(e)*O,l=1+Math.sin(r*1.6)*.04,f=(.74+Math.cos(i)*.1)*l,m=((r*1.1-a)%O+O)%O,y=it(1-m/2.4);J(t,e,Math.cos(a)*f,Math.sin(a)*f,Math.sin(i)*.1,Math.sin(r*.6)*.5,.18,.2+y*.8,.85+y*.4)},ke=[[-.42,.02],[-.13,.31],[.44,-.3]];function Se(t,e){let[o,r,n]=ke,a=(v,w)=>{let I=Math.hypot(w[0]-v[0],w[1]-v[1]);return[(w[1]-v[1])/I,-(w[0]-v[0])/I]},i=a(o,r),l=a(r,n),f=i[0]+l[0],m=i[1]+l[1],y=2*e/(f*f+m*m),s=[o[0]+i[0]*e,o[1]+i[1]*e],c=[r[0]+f*y,r[1]+m*y],g=[n[0]+l[0]*e,n[1]+l[1]*e],d=Math.hypot(c[0]-s[0],c[1]-s[1]),M=Math.hypot(g[0]-c[0],g[1]-c[1]),h=t*(d+M);if(h<=d){let v=h/d;return[s[0]+(c[0]-s[0])*v,s[1]+(c[1]-s[1])*v]}let p=(h-d)/M;return[c[0]+(g[0]-c[0])*p,c[1]+(g[1]-c[1])*p]}var Te=(t,e,o,{time:r})=>{if(e%4===0){let y=Math.ceil(o/4),s=e/4,c=Math.max(1,Math.min(4,Math.round(y/18))),g=Math.floor(y/c),d=Math.min(c-1,Math.floor(s/Math.max(1,g))),M=d===c-1?y-g*(c-1):g,h=(s-d*g)/Math.max(1,M-1),[p,v]=Se(Math.min(1,h),(d-(c-1)/2)*.078),w=it((r-.35-h*.4)/.2);lt(t,e,p*(1-.06),v*(1-.06),.4,.3+w*.7,1.05+(1-w)*.25);return}let n=e-Math.ceil(e/4),a=Math.max(1,o-Math.ceil(o/4)),i=n%3,l=n/a*O-Math.PI/2+r*(i===2?-.1:.12),f=Math.max(0,1-Math.abs(r-.8)/.35)*.06,m=.76+i*.095+f*(i+1)*.5;lt(t,e,Math.cos(l)*m,Math.sin(l)*m,0,[.5,.32,.18][i],.82)},Ae=(t,e,o,{time:r})=>{let n=Math.sin(r*26)*.09*Math.exp(-r*3.2);if(e%4===0){let l=Math.ceil(o/4),f=e/4,m=o>200?3:2,y=Math.ceil(l/m),c=Math.floor(f/m)/Math.max(1,y-1),g=(f%m-(m-1)/2)/(m/2),d=c<.8,M=g*(d?.15-c/.8*.045:.12),h=d?-.56+c/.8*.74:.36+(c-.8)/.2*.16;lt(t,e,M+n,h,.4,1,1.05);return}let a=Rt(e,o),i=.84+Math.sin(r*1.3+St(e)*O)*.1;J(t,e,a.x*i+n*.5,a.y*i,a.z*i,r*.18,.3,.28,.85)},Le={idle:de,thinking:be,searching:ge,reading:ve,writing:ye,solving:Me,listening:xe,waiting:we,done:Te,error:Ae};function Dt(t,e,o,r,n=.5){let a=Le[e],i={time:r,level:n};for(let l=0;l<o;l+=1)a(t,l,o,i);return t}var It=class{constructor(e,o,r){this.moving=!1;this.count=e,this.points=new Float32Array(e*5),this.target=new Float32Array(e*5),this.from=new Float32Array(e*5),this.state=o,this.since=r,Dt(this.points,o,e,0)}set(e,o,r=!1){e!==this.state&&(this.from.set(this.points),this.state=e,this.since=o,this.moving=!r)}step(e,o=.5){let r=Math.max(0,e-this.since);if(Dt(this.target,this.state,this.count,r,o),!this.moving||r>=.95)return this.moving=!1,this.points.set(this.target),this.points;for(let n=0;n<this.count;n+=1){let a=n*5,i=St(n+3)*.32,l=it((r/.95-i)/(1-i)),f=Math.sin(l*Math.PI),m=f*.55*(St(n+71)>.5?1:-1),y=this.from[a]+(this.target[a]-this.from[a])*l,s=this.from[a+1]+(this.target[a+1]-this.from[a+1])*l,c=this.from[a+2]+(this.target[a+2]-this.from[a+2])*l,g=Math.cos(m),d=Math.sin(m),M=1+f*.1;this.points[a]=(y*g+c*d)*M,this.points[a+1]=s*M,this.points[a+2]=(-y*d+c*g)*M;for(let h=3;h<5;h+=1)this.points[a+h]=this.from[a+h]+(this.target[a+h]-this.from[a+h])*l}return this.points}};function Ee(t,e,o){let r=Math.min(2,window.devicePixelRatio||1),n=Math.round(e*r),a=Math.round(o*r);(t.width!==n||t.height!==a)&&(t.width=n,t.height=a);let i=t.getContext("2d");return i?(i.setTransform(r,0,0,r,0,0),i.clearRect(0,0,e,o),i):null}var kt=new Float32Array(2304),rt=12,Fe=1/26,Ie=t=>({places:new Float32Array(t*3*rt),newest:0,filled:0,at:-1});function Re(t,e,o,r){if(r-t.at<Fe&&t.filled>0)return;t.at=r,t.newest=(t.newest+1)%rt,t.filled=Math.min(rt,t.filled+1);let n=t.newest*o*3;for(let a=0;a<o;a+=1)t.places[n+a*3]=e[a*5],t.places[n+a*3+1]=e[a*5+1],t.places[n+a*3+2]=e[a*5+2]}var Ft=["\xB7",":","+","=","x","*","%","#","@"];function _e({context:t,points:e,count:o,cx:r,cy:n,reach:a,size:i,finish:l,colour:f,strength:m=1,lean:y,past:s}){t.fillStyle=f,t.strokeStyle=f;let c=.42+i*.0112,g=i>=48?1:.62+(Math.max(16,i)-16)*(.38/32),d=h=>{let p=h*5,v=e[p+2],w=1/(1-v*.16),I=e[p]*a*w,x=e[p+1]*a*w;if(y&&y.by>.01){let k=I-y.x,A=x-y.y,E=Math.hypot(k,A)||1,F=Math.exp(-((E/(a*.42))**2))*a*.24*y.by;I+=k/E*F,x+=A/E*F}return{x:I,y:x,z:v,ink:e[p+3]**g,size:e[p+4]}},M=h=>Math.min(1,Math.max(0,(h+1)/2));if(l==="halftone"||l==="glyphs"){let h=l==="glyphs",p=h?Math.min(34,Math.max(7,Math.round(5+i/7.6))):Math.min(48,Math.max(9,Math.round(7+i/5.2))),v=a*2.3,w=v/p;kt.fill(0);let I=p*p/(o*.95);for(let x=0;x<o;x+=1){let k=d(x),A=(k.x+v/2)/w-.5,E=(k.y+v/2)/w-.5,F=Math.floor(A),P=Math.floor(E),H=k.ink*(.15+.85*M(k.z))*k.size*Math.max(.9,I*.8);for(let $=0;$<2;$+=1)for(let G=0;G<2;G+=1){let U=F+G,_=P+$;if(U<0||_<0||U>=p||_>=p)continue;let N=(G?A-F:1-A+F)*($?E-P:1-E+P);kt[_*p+U]+=H*N}}if(h){t.font=`600 ${w*1.18}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`,t.textAlign="center",t.textBaseline="middle";for(let x=0;x<p;x+=1)for(let k=0;k<p;k+=1){let A=kt[x*p+k];if(A<.06)continue;let E=Math.min(1,A),F=Ft[Math.min(Ft.length-1,Math.floor(E*Ft.length))];t.globalAlpha=m*(.28+.72*E),t.fillText(F,r-v/2+(k+.5)*w,n-v/2+(x+.5)*w)}t.globalAlpha=1;return}t.globalAlpha=m,t.beginPath();for(let x=0;x<p;x+=1)for(let k=0;k<p;k+=1){let A=kt[x*p+k];if(A<.05)continue;let E=w*.56*Math.sqrt(Math.min(1,A)),F=r-v/2+(k+.5+(x%2?.25:-.25))*w,P=n-v/2+(x+.5)*w;t.moveTo(F+E,P),t.arc(F,P,E,0,Math.PI*2)}t.fill(),t.globalAlpha=1;return}if(l==="trails"&&s&&s.filled>1){t.lineCap="round";for(let h=0;h<o;h+=1){let p=e[h*5+3]**g;if(p<.05)continue;let v=M(e[h*5+2]),w=0,I=0;for(let x=0;x<s.filled;x+=1){let k=(s.newest-x+rt)%rt*o*3+h*3,E=1/(1-s.places[k+2]*.16),F=r+s.places[k]*a*E,P=n+s.places[k+1]*a*E;if(x>0){let H=1-x/rt;t.globalAlpha=m*Math.min(1,p*(.2+.8*v))*H*.7,t.lineWidth=c*1.5*(.35+.65*H)*e[h*5+4],t.beginPath(),t.moveTo(w,I),t.lineTo(F,P),t.stroke()}w=F,I=P}}}if(l==="links"){let h=a*.3;t.lineWidth=Math.max(.5,i*.006);let p=[];for(let v=0;v<o;v+=1)p.push(d(v));for(let v=0;v<p.length;v+=1){let w=p[v];if(!(w.ink<.06))for(let I=v+1;I<p.length;I+=1){let x=p[I];if(x.ink<.06)continue;let k=w.x-x.x;if(k>h||k<-h)continue;let A=w.y-x.y;if(A>h||A<-h)continue;let E=(w.z-x.z)*a,F=Math.sqrt(k*k+A*A+E*E);F>h||(t.globalAlpha=m*(1-F/h)*.75*(w.ink+x.ink)*.5*(.2+.8*M((w.z+x.z)/2)),t.beginPath(),t.moveTo(r+w.x,n+w.y),t.lineTo(r+x.x,n+x.y),t.stroke())}}}for(let h=0;h<o;h+=1){let p=d(h);if(p.ink<.02)continue;let v=M(p.z),w=c*(.6+.6*v)*p.size*(l==="links"?.8:l==="trails"?.72:1);t.globalAlpha=m*Math.min(1,p.ink*(.22+.9*v)),t.beginPath(),t.arc(r+p.x,n+p.y,w,0,Math.PI*2),t.fill()}t.globalAlpha=1}var Tt=class{constructor(e,o={}){this.canvas=e;this.raf=0;this.t0=performance.now();this.seen=!0;this.io=null;this.lean={x:0,y:0,by:0};this.tgt={x:0,y:0,by:0};this.level=.5;this.move=e=>{let o=this.canvas.getBoundingClientRect();this.tgt={x:e.clientX-o.left-o.width/2,y:e.clientY-o.top-o.height/2,by:1}};this.leave=()=>{this.tgt.by=0};this.loop=()=>{if(this.raf=requestAnimationFrame(this.loop),!this.seen||typeof document<"u"&&document.hidden)return;let e=this.canvas.clientWidth,o=this.canvas.clientHeight;if(!e||!o)return;let r=Ee(this.canvas,e,o);if(!r)return;let n=this.now(),a=this.swarm.step(n,this.level);this.lean.x+=(this.tgt.x-this.lean.x)*.15,this.lean.y+=(this.tgt.y-this.lean.y)*.15,this.lean.by+=(this.tgt.by-this.lean.by)*.08,this.finish==="trails"&&Re(this.trail,a,this.swarm.count,n),_e({context:r,points:a,count:this.swarm.count,cx:e/2,cy:o/2,reach:Math.min(e,o)*.42,size:Math.min(e,o),finish:this.finish,colour:this.colour,lean:this.lean,past:this.trail})};this.state=o.state||"idle",this.colour=o.colour||"#EDEAF6",this.finish=o.finish||"dots";let r=o.size||Math.max(e.clientWidth,24);this.swarm=new It(pe(r),this.state,0),this.trail=Ie(this.swarm.count),typeof IntersectionObserver<"u"&&(this.io=new IntersectionObserver(n=>{this.seen=n[0]?.isIntersecting??!0}),this.io.observe(e)),e.addEventListener("pointermove",this.move),e.addEventListener("pointerleave",this.leave),this.loop()}set(e){e!==this.state&&(this.state=e,this.swarm.set(e,this.now()))}now(){return(performance.now()-this.t0)/1e3}destroy(){cancelAnimationFrame(this.raf),this.io?.disconnect(),this.canvas.removeEventListener("pointermove",this.move),this.canvas.removeEventListener("pointerleave",this.leave)}};var Wt={chrome:"#F2F3F5",gold:"#FFD38A",copper:"#F7AE92",graphite:"#8E9096"},Pe="chrome",Be=3,Ne=.3,Oe=.2,Ce=`
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`,De=`
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float u_count;
uniform float u_iridescence;
uniform float u_pull;
uniform float u_dark;
uniform vec2 u_mouse;
uniform vec2 u_light;
uniform vec3 u_f0;

const float TAU = 6.28318530718;
const float TILT = -0.32;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Smooth 1D value noise, for the brushed grain that runs along each ribbon.
float lines(float x, float seed) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash(vec2(i, seed)), hash(vec2(i + 1.0, seed)), f);
}

vec2 rotate(vec2 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

// The spine of ribbon k: three swells at different speeds, so it never
// settles into a loop. Near the pointer it leans toward it.
float spine(float x, float k, float lane, float t, vec2 m) {
  float y = lane;
  y += 0.13 * sin(1.15 * x + 0.55 * t + 2.1 * k);
  y += 0.06 * sin(2.6 * x - 0.8 * t + 1.3 * k + 0.7);
  y += 0.025 * sin(5.3 * x + 1.3 * t + 4.0 * k);
  float near = exp(-(x - m.x) * (x - m.x) * 5.0);
  y += (m.y - y) * 0.22 * u_pull * near;
  return y;
}

// A studio to reflect: sky and floor meet at a crisp horizon, a big
// softbox overhead, two strip lights and the key light. Linear light.
vec3 studio(vec3 r, float t) {
  float a = 0.28 * sin(t * 0.11);
  r.xz = rotate(r.xz, a);
  float y = r.y;

  vec3 top = mix(vec3(0.82, 0.83, 0.86), vec3(0.025, 0.025, 0.028), u_dark);
  vec3 horizon = mix(vec3(1.0), vec3(0.16, 0.16, 0.17), u_dark);
  vec3 ground = mix(vec3(0.05, 0.05, 0.055), vec3(0.004), u_dark);
  vec3 sky = mix(horizon, top, smoothstep(0.0, 0.85, y));
  vec3 floor_ = mix(ground * 2.4, ground, smoothstep(0.0, -0.5, y));
  vec3 c = mix(floor_, sky, smoothstep(-0.025, 0.025, y));

  // Overhead softbox, feathered.
  float box = smoothstep(0.6, 0.45, abs(r.x)) * smoothstep(0.42, 0.55, y) *
              smoothstep(1.0, 0.85, y);
  c += box * mix(1.6, 2.2, u_dark);

  // Tall strip lights left and right: warm and cool, faintly.
  float stripL = smoothstep(0.1, 0.03, abs(r.x + 0.78)) * smoothstep(-0.35, -0.1, y) * smoothstep(0.8, 0.5, y);
  float stripR = smoothstep(0.08, 0.02, abs(r.x - 0.72)) * smoothstep(-0.3, -0.05, y) * smoothstep(0.75, 0.45, y);
  c += stripL * vec3(1.25, 1.1, 0.95) * mix(1.0, 1.5, u_dark);
  c += stripR * vec3(0.9, 1.05, 1.3) * mix(0.8, 1.3, u_dark);

  // A low bounce card, so the undersides aren't dead.
  float card = smoothstep(0.7, 0.2, abs(r.x)) * smoothstep(-0.95, -0.7, y) * smoothstep(-0.4, -0.65, y);
  c += card * mix(0.35, 0.18, u_dark);
  return c;
}

vec3 tonemap(vec3 x) {
  x = max(x, 0.0);
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3 linearToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  float px = 1.0 / u_resolution.y;
  vec2 p = rotate((frag - 0.5 * u_resolution) * px, TILT);
  vec2 m = rotate((u_mouse - 0.5) * u_resolution * px, TILT);
  float t = u_time;

  vec3 L = normalize(vec3(u_light, 0.85));
  float count = u_count;
  float spread = mix(0.0, 0.3, clamp((count - 1.0) / 4.0, 0.0, 1.0)) + 0.08 * step(1.5, count);
  float baseWidth = mix(0.13, 0.075, clamp((count - 1.0) / 4.0, 0.0, 1.0));

  // Premultiplied, composited back to front.
  vec3 col = vec3(0.0);
  float alpha = 0.0;

  for (int i = 0; i < 5; i++) {
    float k = float(i);
    if (k >= count) break;
    float f = count > 1.0 ? k / (count - 1.0) : 0.5;
    float lane = (f - 0.5) * spread;
    // Farther ribbons drift a touch slower: a hint of depth.
    float tk = t * mix(0.82, 1.0, f);

    float x = p.x;
    float e = 0.004;
    float c = spine(x, k, lane, tk, m);
    float slope = (spine(x + e, k, lane, tk, m) - spine(x - e, k, lane, tk, m)) / (2.0 * e);
    float stretch = inversesqrt(1.0 + slope * slope);
    float d = (p.y - c) * stretch;

    // Twist along the length; width breathes.
    float theta = 1.5 * x + 0.45 * tk + 1.7 * k + 0.55 * sin(0.7 * x - 0.3 * tk + k);
    float ct = cos(theta);
    float st = sin(theta);
    float hw = baseWidth * (0.82 + 0.22 * sin(0.9 * x + 0.35 * tk + 2.3 * k));
    // Seen edge-on a ribbon still has a little thickness.
    float proj = hw * max(abs(ct), 0.035);

    // Soft contact shadow on whatever is behind, before the ribbon lands.
    float sd = d + 0.045;
    float shadowW = proj + 0.05;
    float shadow = (1.0 - smoothstep(0.35, 1.0, abs(sd) / shadowW)) * mix(0.2, 0.32, u_dark);
    col *= 1.0 - shadow;
    alpha = alpha + shadow * (1.0 - alpha);

    float v = d / (ct >= 0.0 ? proj : -proj);
    float aa = 1.2 * px / proj;
    float cover = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, abs(v));
    if (cover <= 0.0) continue;

    // Ribbon frame: T along, N2 across in the screen plane, Z toward us.
    vec3 T = normalize(vec3(1.0, slope, 0.0));
    vec3 N2 = normalize(vec3(-slope, 1.0, 0.0));
    vec3 B = ct * N2 + st * vec3(0.0, 0.0, 1.0);
    vec3 n = -st * N2 + ct * vec3(0.0, 0.0, 1.0);

    // A shallow arc across the width, rolling over at the edges, plus
    // slow ripples running down the length and a brushed grain.
    float roll = v * 0.45 + v * v * v * 0.5;
    float ripple = sin(x * 13.0 - tk * 2.2 + k * 3.1) * 0.06 + sin(x * 31.0 + tk * 1.3 + k) * 0.015;
    float grain = lines(v * 34.0 + k * 17.0, k) - 0.5;
    n = normalize(n + B * (roll + grain * 0.015) + T * ripple);
    // Edge-on, what shows is the strip's polished edge. It faces us, tipped
    // up a little so it catches the sky rather than sitting on the horizon.
    float edge = smoothstep(0.14, 0.03, abs(ct));
    vec3 rim = B * (st >= 0.0 ? 1.0 : -1.0) + vec3(0.0, 0.2, 0.0);
    n = normalize(mix(n, normalize(rim), edge));
    float back = step(n.z, 0.0);
    n *= 1.0 - 2.0 * back;

    vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
    vec3 env = studio(r, t);

    float facing = clamp(n.z, 0.0, 1.0);
    vec3 F = u_f0 + (1.0 - u_f0) * pow(1.0 - facing, 5.0);

    // Thin film: thickness drifts along the ribbon, and the colour shifts
    // with the viewing angle, strongest on the turns.
    float film = 0.5 + 0.5 * sin(x * 1.6 + v * 0.9 + tk * 0.35 + k * 1.9);
    vec3 rainbow = 0.5 + 0.5 * cos(TAU * (film * 1.6 + facing * 1.1 + vec3(0.0, 0.33, 0.67)));
    // Keep the film's brightness level, so it tints the metal, never dims it.
    rainbow = 0.2 + 0.8 * rainbow;
    rainbow /= max(dot(rainbow, vec3(0.2126, 0.7152, 0.0722)), 0.2);
    float sheen = u_iridescence * (0.45 + 0.55 * (1.0 - facing));
    F *= mix(vec3(1.0), rainbow, sheen);

    float rl = max(dot(r, L), 0.0);
    float spec = pow(rl, 90.0) * 5.0 + pow(rl, 14.0) * 0.55;

    vec3 lit = env * F + spec * F;
    lit *= mix(1.0, 0.72, back) * (0.94 + grain * 0.12);
    lit *= mix(0.86, 1.0, f);
    vec3 rgb = linearToSrgb(tonemap(lit * 1.05));

    col = col * (1.0 - cover) + rgb * cover;
    alpha = alpha * (1.0 - cover) + cover;
  }

  // A hair of dither, so the long gradients never band. Faint shadows
  // need it on alpha too, or they step into contour lines.
  float dither = (hash(frag + fract(t) * 91.0) - 0.5) / 255.0;
  col += dither * alpha;
  alpha = clamp(alpha + dither * step(0.0005, alpha) * 1.5, 0.0, 1.0);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
}
`;function Ut(){return typeof process<"u"&&!1}function ze(t,e,o){return Math.min(o,Math.max(e,t))}function _t(t,e,o,r){return typeof t!="number"||!Number.isFinite(t)?e:ze(t,o,r)}function We(t){let e=t.replace("#","").trim(),o=e.length===3?e.split("").map(a=>a+a).join(""):e.padEnd(6,"0").slice(0,6),r=Number.parseInt(o,16);return(Number.isNaN(r)?[.8,.8,.8]:[(r>>16&255)/255,(r>>8&255)/255,(r&255)/255]).map(a=>a<=.04045?a/12.92:((a+.055)/1.055)**2.4)}function He(){if(typeof document>"u")return!1;let t=document.documentElement;if(t.classList.contains("dark"))return!0;if(t.classList.contains("light"))return!1;let e=t.getAttribute("data-theme");return e==="dark"?!0:e==="light"?!1:window.matchMedia("(prefers-color-scheme: dark)").matches}function Ht(t){return t==="dark"?!0:t==="light"?!1:He()}function Gt(t,e,o){let r=t.createShader(e);return r?(t.shaderSource(r,o),t.compileShader(r),t.getShaderParameter(r,t.COMPILE_STATUS)?r:(Ut()&&console.warn("ShaderMetal: shader failed to compile",t.getShaderInfoLog(r)),t.deleteShader(r),null)):null}var Ge=24e5,at={x:-.45,y:.55};function qt(t,e={}){let o={interactive:!0,theme:"auto",...e},r={x:.5,y:.5},n={x:.5,y:.5},a={...at},i={...at},l=0,f=0,m=Ht(o.theme??"auto"),y=m?1:0;o.onThemeChange?.(m);let s=t.getContext("webgl",{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1,powerPreference:"high-performance"});if(!s)return null;let c=null,g=null,d=null,M=null,h=null,p=null,v=null,w=null,I=null,x=null,k=null,A=null,E=null,F=()=>{if(c=Gt(s,s.VERTEX_SHADER,Ce),g=Gt(s,s.FRAGMENT_SHADER,De),!c||!g)return c&&s.deleteShader(c),g&&s.deleteShader(g),!1;if(d=s.createProgram(),!d)return s.deleteShader(c),s.deleteShader(g),!1;if(s.attachShader(d,c),s.attachShader(d,g),s.linkProgram(d),!s.getProgramParameter(d,s.LINK_STATUS))return Ut()&&console.warn("ShaderMetal: program failed to link",s.getProgramInfoLog(d)),s.deleteProgram(d),s.deleteShader(c),s.deleteShader(g),!1;s.useProgram(d),M=s.createBuffer(),s.bindBuffer(s.ARRAY_BUFFER,M),s.bufferData(s.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),s.STATIC_DRAW);let u=s.getAttribLocation(d,"a_position");s.enableVertexAttribArray(u),s.vertexAttribPointer(u,2,s.FLOAT,!1,0,0);let S=d,L=R=>s.getUniformLocation(S,R);return h=L("u_resolution"),p=L("u_time"),v=L("u_count"),w=L("u_iridescence"),I=L("u_pull"),x=L("u_dark"),k=L("u_mouse"),A=L("u_light"),E=L("u_f0"),!0};if(!F())return null;let P=()=>{let u=t.parentElement;if(!u)return!1;let S=u.clientWidth,L=u.clientHeight;if(S<=0||L<=0)return!1;let R=Math.min(window.devicePixelRatio||1,2,Math.sqrt(Ge/(S*L))),D=Math.max(1,Math.floor(S*R)),Y=Math.max(1,Math.floor(L*R));return t.style.width=`${S}px`,t.style.height=`${L}px`,C(),D===t.width&&Y===t.height?!1:(t.width=D,t.height=Y,s.viewport(0,0,t.width,t.height),!0)},H="",$=()=>{let u=o.color||Wt[o.metal??Pe]||Wt.chrome;u!==H&&(H=u,s.uniform3fv(E,We(u)))},G=window.matchMedia("(prefers-reduced-motion: reduce)"),U=!0,_=0,N=!1,V=!1,j=0,Q=0,ht=()=>U&&document.visibilityState!=="hidden";function C(){_||N||V||(j=performance.now(),_=requestAnimationFrame(X))}let ut=()=>Math.abs(n.x-r.x)>.001||Math.abs(n.y-r.y)>.001||Math.abs(i.x-a.x)>.001||Math.abs(i.y-a.y)>.001||Math.abs(f-l)>.001||Math.abs((m?1:0)-y)>.001,X=u=>{if(_=0,V)return;let S=Math.min(.05,Math.max(0,(u-j)/1e3));if(j=u,!ht())return;let L=!G.matches;L&&(Q+=S);let R=Y=>1-Math.exp(-S*Y);r.x+=(n.x-r.x)*R(3),r.y+=(n.y-r.y)*R(3),a.x+=(i.x-a.x)*R(5),a.y+=(i.y-a.y)*R(5),l+=(f-l)*R(2.5),y+=((m?1:0)-y)*R(6),$();let D=_t(o.speed,Ne,0,4);s.uniform2f(h,t.width,t.height),s.uniform1f(p,Q*D*3+11),s.uniform1f(v,Math.round(_t(o.ribbons,Be,1,5))),s.uniform1f(w,_t(o.iridescence,Oe,0,1)),s.uniform1f(I,o.interactive===!1?0:l),s.uniform1f(x,y),s.uniform2f(k,r.x,r.y),s.uniform2f(A,a.x,a.y),s.clearColor(0,0,0,0),s.clear(s.COLOR_BUFFER_BIT),s.drawArrays(s.TRIANGLES,0,6),(L||ut())&&(_=requestAnimationFrame(X))},mt=()=>{N||V||(cancelAnimationFrame(_),_=0,j=performance.now(),X(j))},st=new ResizeObserver(()=>{P()&&mt()});t.parentElement&&st.observe(t.parentElement);let tt=new IntersectionObserver(([u])=>{U=u?.isIntersecting??!0,C()});tt.observe(t);let et=()=>C();document.addEventListener("visibilitychange",et);let T=()=>C();G.addEventListener("change",T);let q=()=>{let u=Ht(o.theme??"auto");u!==m&&(m=u,o.onThemeChange?.(m),C())},z=new MutationObserver(q);z.observe(document.documentElement,{attributes:!0,attributeFilter:["class","data-theme","style"]});let Z=window.matchMedia("(prefers-color-scheme: dark)");Z.addEventListener("change",q);let K=u=>{if(o.interactive===!1)return;let S=t.getBoundingClientRect();if(S.width<=0||S.height<=0)return;let L=(u.clientX-S.left)/S.width,R=1-(u.clientY-S.top)/S.height,D=L>=0&&L<=1&&R>=0&&R<=1;f=D?1:0,D?(n.x=L,n.y=R,i.x=(L*2-1)*.9,i.y=(R*2-1)*.9):(i.x=at.x,i.y=at.y),C()};window.addEventListener("pointermove",K,{passive:!0});let nt=u=>{u.preventDefault(),V=!0,cancelAnimationFrame(_),_=0},b=()=>{N||!F()||(V=!1,H="",s.viewport(0,0,t.width,t.height),C())};return t.addEventListener("webglcontextlost",nt),t.addEventListener("webglcontextrestored",b),P(),C(),{setOptions(u){o={...o,...u},o.interactive===!1&&(f=0,i.x=at.x,i.y=at.y),q(),C()},destroy(){N=!0,cancelAnimationFrame(_),_=0,st.disconnect(),tt.disconnect(),z.disconnect(),document.removeEventListener("visibilitychange",et),G.removeEventListener("change",T),Z.removeEventListener("change",q),window.removeEventListener("pointermove",K),t.removeEventListener("webglcontextlost",nt),t.removeEventListener("webglcontextrestored",b),s.deleteProgram(d),s.deleteShader(c),s.deleteShader(g),s.deleteBuffer(M);let u=s.getExtension("WEBGL_lose_context");queueMicrotask(()=>{!t.isConnected&&!s.isContextLost()&&u?.loseContext()})}}}return Zt(Ue);})();
