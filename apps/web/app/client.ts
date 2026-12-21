export type Dish={id:string,name:string,restaurant:string,price:number,eta:number,veg_type:string,spice_level:number,quantity?:number}
export type State={items:Dish[],results:Dish[],total:number,profile:Record<string,string|number>,messages:string[],trace?:string[],preview?:{confirmation_id:string,total:number,second:boolean,eta:number},order?:{id:string,status:string},history?:{id:string,status:string,total:number}[],mode:string,guest?:boolean}
export const initial:State={items:[],results:[],total:0,profile:{city:'Bengaluru',diet:'veg',budget:500,allergies:'',address:''},messages:[],mode:'Prototype'}
const demo=['Paneer tikka bowl','Masala khichdi','Veg biryani'].map((name,i)=>({name,id:'D000'+(i+1),restaurant:'Chilli Kitchen',price:220+i*25,eta:25,veg_type:'veg',spice_level:i+2}))
let s=initial
export async function request(action:string,data:Record<string,unknown>={}):Promise<State>{
await new Promise(r=>setTimeout(r,180))
s={...s}
if(action==='profile')s.profile=data as State['profile']
if(action==='chat'){s.messages=[...s.messages,String(data.text),'Try these vegetarian bowls under ₹300.'];s.results=demo}
if(action==='cart'){s.items=s.items.filter(d=>d.id!==data.id);if(data.quantity)s.items.push({...demo.find(d=>d.id===data.id)!,quantity:Number(data.quantity)});s.preview=undefined}
s.total=s.items.reduce((a,d)=>a+d.price*d.quantity!,0)
if(action==='preview')s.preview={confirmation_id:'demo',total:s.total,second:false,eta:25}
if(action==='place'&&s.preview){if(s.total>2000&&!s.preview.second)s.preview.second=true;else {s.order={id:'1',status:'PLACED'};s.items=[];s.preview=undefined;s.total=0}}
if(action==='cancel')s.order={id:'1',status:'CANCELLED'}
return s
}
