export type Action='idle'|'magic'|'evolve'|'level'|'xp'
export const durations:Record<Action,number>
export function bind(source:string,rig:{layers:(string|number)[][]}):unknown
export function frame(roster:Record<string,unknown[]>,id:string,tier:number,action:Action,seconds:number,prefix:string):string
