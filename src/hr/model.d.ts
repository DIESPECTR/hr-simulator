export type Metrics = { happiness:number; savings:number; engagement:number; initiatives:number; tension:number; helped:number };
export type Message = { from:'employee'|'hr'|'system'; text:string };
export type Choice = { id:string; label:string; messages:Message[]; effect:Partial<Metrics>; event:string; achievement?:string; followup?:Choice[] };
export type Scenario = { id:string; name:string; role:string; age:number; bio:string; color:string; title:string; category:string; opening:string[]; choices:Choice[] };
export type RecordEntry = { scenarioId:string; choiceId:string; followupId?:string; interactive?:true; exit?:{at:number; option:number} };
export type GameState = { version:1; started:boolean; records:RecordEntry[]; pending:null|RecordEntry; revealed:number; introRead:boolean; seen:string[]; speed:number };
