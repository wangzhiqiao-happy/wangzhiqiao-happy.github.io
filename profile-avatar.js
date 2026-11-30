(() => {
  const key='melfy.profile.avatar.v1', input=document.querySelector('#avatarFile');
  function display(url){
    for(const el of document.querySelectorAll('#openProfile,.member-avatar'))
      el.style.backgroundImage='url("'+url+'")';
  }
  try{const old=localStorage.getItem(key);if(old?.startsWith('data:image/jpeg;base64,'))display(old)}catch{}
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    input.disabled=true;
    const url=URL.createObjectURL(file), status=document.querySelector('#memberStatus');
    try{
      const img=new Image();img.src=url;await img.decode();
      const canvas=document.createElement('canvas');canvas.width=canvas.height=192;
      const ctx=canvas.getContext('2d'), side=Math.min(img.width,img.height);
      ctx.fillStyle='#eee';ctx.fillRect(0,0,192,192);
      ctx.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,192,192);
      const cropped=canvas.toDataURL('image/jpeg',.85);
      localStorage.setItem(key,cropped);display(cropped);status.textContent='头像已保存';
    }catch{status.textContent='头像未保存，请检查设备空间或选择 JPG、PNG 图片。'}
    finally{URL.revokeObjectURL(url);input.disabled=false;input.value=''}
  };
})();
