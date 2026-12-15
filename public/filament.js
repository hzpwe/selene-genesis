// A strategy is drawn as a twisted torus. All inputs are dimensionless except handoff time.
(() => {
 const TAU=Math.PI*2;
 class Filament extends HTMLElement {
   static observedAttributes=['lobes','twist','tube','depth','still'];
   connectedCallback(){
     this.canvas=document.createElement('canvas');
     this.canvas.style.cssText='display:block;width:100%;height:100%';
     this.replaceChildren(this.canvas);
     this.context=this.canvas.getContext('2d');
     if(!this.context)return;
     this.reduce=matchMedia('(prefers-reduced-motion: reduce)');
     this.phase=0;
     this.seen=false;
     this.refresh=()=>{this.ink=getComputedStyle(this).color;this.draw()};
     this.reduce.addEventListener('change',this.update);
     this.io=new IntersectionObserver(([entry])=>{this.seen=entry.isIntersecting;this.update()});
     this.io.observe(this);
     this.size=new ResizeObserver(()=>this.setup());
     this.size.observe(this);
     window.addEventListener('selene:appearance',this.refresh);
     this.setup();
   }
   disconnectedCallback(){
     this.io?.disconnect();this.size?.disconnect();this.reduce?.removeEventListener('change',this.update);
     cancelAnimationFrame(this.frame);window.removeEventListener('selene:appearance',this.refresh);
   }
   attributeChangedCallback(){if(this.isConnected && this.context)this.setup()}
   setup(){
     const small=this.clientWidth<180;
     const px=Math.min(2,window.devicePixelRatio||1);
     this.canvas.width=Math.max(1,this.clientWidth*px);
     this.canvas.height=Math.max(1,this.clientHeight*px);
     const N=small?29:110,M=small?82:258;
     const lobes=Math.round(Math.min(14,Math.max(3,Number(this.getAttribute('lobes'))||8)));
     const twist=Number(this.getAttribute('twist'))||1.6;
     const tube=Number(this.getAttribute('tube'))||.255;
     const depth=Number(this.getAttribute('depth'))||.19;
     this.paths=Array.from({length:N},(_,i)=>{
       const v=TAU*i/N,coords=new Float32Array(M*3);
       for(let j=0;j<M;j++){
         const u=TAU*j/M,w=lobes*u+twist*Math.sin(v);
         const r=.49+tube*Math.cos(v)+depth*Math.cos(w);
         const a=u+.34*Math.sin(v)+.10*Math.sin(w);
         coords[3*j]=r*Math.cos(a);
         coords[3*j+1]=r*Math.sin(a);
         coords[3*j+2]=tube*Math.sin(v)+.18*Math.sin(w);
       }
       return coords;
     });
     this.refresh();this.update();
   }
   draw(){
     if(!this.paths)return;
     const ctx=this.context,w=this.canvas.width,h=this.canvas.height,scale=Math.min(w,h)*.47;
     const tilt=.49+.31*Math.sin(this.phase*2.7),ct=Math.cos(tilt),st=Math.sin(tilt);
     ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);
     ctx.setTransform(scale,0,0,scale,w/2,h/2);ctx.rotate(this.phase-.38);
     ctx.lineWidth=.76/scale;ctx.globalCompositeOperation='lighter';
     ctx.strokeStyle=this.ink;
     this.paths.forEach((p,i)=>{
       ctx.globalAlpha=.34+.22*Math.sin(TAU*i/this.paths.length);
       ctx.beginPath();
       for(let j=0;j<p.length;j+=3){
         const x=p[j],y=p[j+1],z=p[j+2],k=1/(1-(z*ct+y*st)*.17);
         ctx.lineTo(x*k,(y*ct-z*st)*k);
       }
       ctx.closePath();ctx.stroke();
     });
   }
   update=()=>{
     cancelAnimationFrame(this.frame);
     if(!this.seen||this.reduce.matches||this.hasAttribute('still'))return;
     let prev=0;
     const tick=t=>{
       if(t-prev>=50){this.phase+=Math.min(80,t-prev)*.00014;prev=t;this.draw()}
       this.frame=requestAnimationFrame(tick);
     };
     this.frame=requestAnimationFrame(tick);
   }
 }
 customElements.define('gene-art',Filament);
})();
