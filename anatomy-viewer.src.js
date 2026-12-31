import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
let loaded
async function body(){
 if(!window.ridgeBody)await new Promise((ok,fail)=>{
  const script=document.createElement('script')
  script.src='anatomy-data.js';script.onload=ok;script.onerror=fail;document.head.append(script)
 })
 const packed=Uint8Array.from(atob(window.ridgeBody),c=>c.charCodeAt(0))
 const bytes=await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 return (await new GLTFLoader().parseAsync(bytes,'')).scene
}
window.ridgeViewer=async function(host,groupFor,pick){
 const figure=await(loaded??=body())
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.7))
 const canvas=renderer.domElement
 canvas.style='display:block;width:100%;height:100%;touch-action:pan-y'
 canvas.setAttribute('aria-label','Anatomical muscle map. Drag horizontally or use arrow keys to rotate.')
 canvas.tabIndex=0
 host.replaceChildren(canvas)
 const scene=new T.Scene(),pivot=new T.Group(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,10)
 camera.position.z=4
 const box=new T.Box3().setFromObject(figure),center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
 figure.position.sub(center)
 pivot.add(figure);scene.add(pivot)
 const lamp=new T.DirectionalLight(0xfffaff,1.85)
 lamp.position.set(3,4,5)
 scene.add(new T.HemisphereLight(0xffffff,0xe0ebff,1.65),lamp)
 const materials={},parts=[]
 figure.traverse(o=>{
  if(!o.isMesh)return
  const g=o.userData.layer==='bones'||o.material.name==='Bone'?'frame':groupFor(o.userData.name||o.name)
  o.userData.region=g
  o.material=materials[g]??=new T.MeshStandardMaterial({roughness:.9,vertexColors:false})
  parts.push(o)
 })
 let zoom=1,y=0,yaw=0,raf
 function draw(){
  if(raf)return
  raf=requestAnimationFrame(()=>{raf=0;renderer.render(scene,camera)})
 }
 function view(){
  const w=host.clientWidth,h=host.clientHeight
  if(!w||!h)return
  const scale=Math.max(size.y,size.x*h/w)*.53/zoom
  camera.top=scale;camera.bottom=-scale;camera.left=-scale*w/h;camera.right=-camera.left
  camera.position.y=y;camera.updateProjectionMatrix()
  renderer.setSize(w,h,false);draw()
 }
 const observer=new ResizeObserver(view);observer.observe(host)
 function spin(angle){yaw=angle;pivot.rotation.y=angle;draw()}
 let origin
 canvas.onpointerdown=e=>{origin=[e.clientX,e.clientY,yaw];canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{if(origin)spin(origin[2]+(e.clientX-origin[0])*.015)}
 canvas.onpointercancel=()=>origin=null
 canvas.onpointerup=e=>{
  if(origin&&Math.hypot(e.clientX-origin[0],e.clientY-origin[1])<6){
   const r=canvas.getBoundingClientRect(),ray=new T.Raycaster()
   ray.setFromCamera(new T.Vector2((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height),camera)
   const hit=ray.intersectObjects(parts,false)[0]
   if(hit)pick(hit.object.userData.region,hit.object.userData.name)
  }
  origin=null
 }
 canvas.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();spin(yaw+(e.key==='ArrowLeft'?-.3:.3))}}
 view()
 return {spin,focus(zone){zoom=zone?1.7:1;y=zone*size.y*.196;view()},
 paint(colours,selected){
  for(const [key,m] of Object.entries(materials)){
   const col=colours[key]||(key==='frame'?'#797f80':'#abb2b1')
   m.color.set(col);m.emissive.set(col);m.emissiveIntensity=key===selected?.32:.045
  }
  draw()
 }}
}
