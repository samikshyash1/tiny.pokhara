const denied = new Set(['no','private','agricultural','forestry']);
export function accessible(tags, mode) {
  const walk = mode === 'Walk';
  const vehicle = ['Motorcycle','Scooter'].includes(mode) ? 'motorcycle' : 'motorcar';
  const specific = walk ? tags.foot : tags[vehicle] ?? tags.motor_vehicle ?? tags.vehicle;
  if (denied.has(specific ?? tags.access)) return false;
  if (specific === 'yes' || specific === 'designated') return true;
  return walk ? !['motorway','motorway_link','cycleway','trunk_link'].includes(tags.highway)
    : !['footway','pedestrian','cycleway','bridleway','path','steps','corridor','track'].includes(tags.highway);
}

export function direction(tags,mode) {
  const rule = mode === 'Walk' ? tags['oneway:foot']
    : (['Motorcycle','Scooter'].includes(mode) ? tags['oneway:motorcycle'] : null)
      ?? tags.oneway ?? (tags.junction === 'roundabout' || tags.highway === 'motorway' ? 'yes' : 'no');
  return rule === '-1' ? -1 : ['yes','true','1'].includes(rule) ? 1 : 0;
}

export function buildGraph({ways,restrictions=[]},mode) {
  const nodes = new Map(), turns = new Map();
  const add = ([id,x,z]) => {
    if (!nodes.has(id)) nodes.set(id,{id,x,z,edges:[]});
    return nodes.get(id);
  };
  for (const [tags,points] of ways) {
    if (!accessible(tags,mode)) continue;
    const dir = direction(tags,mode);
    for (let i=1;i<points.length;i++) {
      const a=add(points[i-1]), b=add(points[i]);
      const length=Math.hypot(a.x-b.x,a.z-b.z);
      if (!length) continue;
      if (dir >= 0) a.edges.push({target:b,way:tags.id,length});
      if (dir <= 0) b.edges.push({target:a,way:tags.id,length});
    }
  }
  if (mode !== 'Walk') for (const [,tags,members] of restrictions) {
    const via=members.find(([role,type])=>role==='via' && type==='n');
    const from=members.find(([role])=>role==='from');
    const to=members.find(([role])=>role==='to');
    if (!via || !from || !to || !tags.restriction) continue;
    const key=via[2]+'/'+from[2];
    if (!turns.has(key)) turns.set(key,[]);
    turns.get(key).push({only:tags.restriction.startsWith('only_'),way:to[2],uTurn:tags.restriction==='no_u_turn'});
  }
  return {nodes,turns};
}
