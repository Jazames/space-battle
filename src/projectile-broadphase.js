export function sweptNearShip(before,after,oldPosition,position,radius){
 const ax=before[0]-oldPosition[0],ay=before[1]-oldPosition[1],az=before[2]-oldPosition[2];
 const dx=after[0]-position[0]-ax,dy=after[1]-position[1]-ay,dz=after[2]-position[2]-az;
 const t=Math.max(0,Math.min(1,-(ax*dx+ay*dy+az*dz)/(dx*dx+dy*dy+dz*dz||1)));
 return (ax+dx*t)**2+(ay+dy*t)**2+(az+dz*t)**2<=radius*radius;
}
