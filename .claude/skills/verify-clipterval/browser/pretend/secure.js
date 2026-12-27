export const WHEN_UNLOCKED_THIS_DEVICE_ONLY=1,AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY=2,AFTER_FIRST_UNLOCK=3;
export const getItemAsync=async k=>localStorage.getItem('sec.'+k);
export const setItemAsync=async(k,v)=>localStorage.setItem('sec.'+k,v);
export const deleteItemAsync=async k=>localStorage.removeItem('sec.'+k);
