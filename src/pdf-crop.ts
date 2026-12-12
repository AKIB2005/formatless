export type Crop = { x:number; y:number; width:number; height:number }

/** Map a top-left viewport rectangle to the unrotated original crop box. */
export function composeCrop(current: Crop | undefined, visible: Crop, rotation: number): Crop {
  const {x,y,width:w,height:h}=visible
  if (![x,y,w,h].every(Number.isFinite) || x<0 || y<0 || w<=0 || h<=0 || x+w>1.000001 || y+h>1.000001) throw Error('Invalid crop selection.')
  const angle=((rotation%360)+360)%360
  const mapped = angle===0 ? {x,y,width:w,height:h} : angle===90 ? {x:y,y:1-x-w,width:h,height:w} : angle===180 ? {x:1-x-w,y:1-y-h,width:w,height:h} : angle===270 ? {x:1-y-h,y:x,width:h,height:w} : null
  if (!mapped) throw Error('Page rotation must be a multiple of 90 degrees.')
  const base=current ?? {x:0,y:0,width:1,height:1}
  return {x:base.x+mapped.x*base.width,y:base.y+mapped.y*base.height,width:mapped.width*base.width,height:mapped.height*base.height}
}
