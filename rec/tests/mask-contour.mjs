// Test helper: rasterize shapes to a mask, extract outer contour (Moore tracing).
export function rasterize(w,h,inside){
  const mask=new Uint8Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) if(inside(x+0.5,y+0.5)) mask[y*w+x]=1;
  return mask;
}
export function outerContour(mask,w,h){
  // find start
  let start=-1;
  for(let i=0;i<mask.length;i++) if(mask[i]){start=i;break;}
  if(start<0) return [];
  const dirs=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
  let cx=start%w, cy=(start/w)|0, dir=6; // came from north-west-ish
  const pts=[]; let guard=w*h*4;
  do{
    pts.push({x:cx,y:cy});
    let found=false;
    for(let k=0;k<8;k++){
      const d=(dir+6+k)%8; // start search from back-left
      const nx=cx+dirs[d][0], ny=cy+dirs[d][1];
      if(nx>=0&&ny>=0&&nx<w&&ny<h&&mask[ny*w+nx]){cx=nx;cy=ny;dir=d;found=true;break;}
    }
    if(!found) break;
  }while(!(cx===start%w&&cy===((start/w)|0))&&--guard>0);
  return pts;
}
export const distToSeg=(x,y,a,b)=>{
  const dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy||1e-9;
  const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/l2));
  return Math.hypot(x-(a.x+t*dx),y-(a.y+t*dy));
};
