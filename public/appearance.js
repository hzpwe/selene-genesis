(() => {
  const tones = {ember:'Ember', tide:'Tide', iris:'Iris', jade:'Jade', rose:'Rose'};
  const key = 'selene:accent:1';
  const root = document.documentElement;
  function apply(value) {
    root.dataset.tone = Object.hasOwn(tones,value) ? value : 'ember';
    document.querySelectorAll('.tone-sheet [data-pick]').forEach(item =>
      item.setAttribute('aria-pressed',String(item.dataset.pick===root.dataset.tone)));
    dispatchEvent(new Event('selene:appearance'));
  }
  try {apply(localStorage.getItem(key))} catch {apply('ember')}
  addEventListener('storage',e=>{if(e.key===key)apply(e.newValue)});
  document.addEventListener('click',e=>{
    const button=e.target.closest('.tone-trigger');
    if(!button)return;
    const modal=document.createElement('dialog');
    modal.className='tone-sheet';
    modal.setAttribute('aria-label','Accent color');
    modal.innerHTML='<header><b>Accent color</b><button aria-label="Close colors">×</button></header>'+
      Object.entries(tones).map(([id,name])=>'<button data-pick="'+id+'" data-tone="'+id+'" aria-pressed="'+(root.dataset.tone===id)+'"><i></i>'+name+'</button>').join('');
    document.body.append(modal);
    modal.querySelector('header button').onclick=()=>modal.close();
    modal.addEventListener('close',()=>{modal.remove();button.focus({preventScroll:true})},{once:true});
    modal.addEventListener('click',event=>{
      const choice=event.target.closest('[data-pick]');
      if(choice){
        apply(choice.dataset.pick);
        try{localStorage.setItem(key,root.dataset.tone)}catch{}
      }else if(event.target===modal){
        const r=modal.getBoundingClientRect();
        if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)modal.close();
      }
    });
    modal.showModal();
    const rect=button.getBoundingClientRect();
    modal.style.left=Math.max(10,Math.min(innerWidth-modal.offsetWidth-12,rect.right-modal.offsetWidth))+'px';
    modal.style.top=Math.max(8,Math.min(innerHeight-modal.offsetHeight-8,rect.bottom+10))+'px';
    modal.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  });
})();
