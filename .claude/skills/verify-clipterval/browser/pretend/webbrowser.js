export const openAuthSessionAsync=async u=>{const url=await window.openPage(u);return url?{type:'success',url}:{type:'cancel'}};
