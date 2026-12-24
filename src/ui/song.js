// Keeps one song the player picked in this browser (IndexedDB); it never leaves the device.
const store=()=>new Promise((resolve,reject)=>{
  const request=window.indexedDB.open('tiny-pokhara',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('music');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
});
async function run(mode,work){
  const db=await store();
  return new Promise((resolve,reject)=>{
    const t=db.transaction('music',mode),request=work(t.objectStore('music'));
    t.oncomplete=()=>{db.close();resolve(request.result);};
    t.onerror=()=>{db.close();reject(t.error);};
  });
}
export const saveSong=file=>run('readwrite',music=>music.put(file,'song'));
export const loadSong=()=>window.indexedDB?run('readonly',music=>music.get('song')).catch(()=>null):Promise.resolve(null);
