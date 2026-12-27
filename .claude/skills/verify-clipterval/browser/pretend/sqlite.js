import React,{createContext,useContext,useEffect,useState} from 'react';
import init from './sql-asm.js';
const C=createContext(null);
export const useSQLiteContext=()=>useContext(C);
export function SQLiteProvider({children,onInit}){const[db,set]=useState(null);useEffect(()=>{(async()=>{const S=await init();const d=new S.Database();
const flat=a=>a.flat();const q=(s,p)=>{const st=d.prepare(s);st.bind(p);const r=[];while(st.step())r.push(st.getAsObject());st.free();return r};
const o={execAsync:async s=>{d.exec(s)},runAsync:async(s,...p)=>{q(s,flat(p))},getFirstAsync:async(s,...p)=>q(s,flat(p))[0]??null,getAllAsync:async(s,...p)=>q(s,flat(p)),withTransactionAsync:async t=>{d.exec('BEGIN');try{await t();d.exec('COMMIT')}catch(e){d.exec('ROLLBACK');throw e}}};
await onInit(o);
if(!location.search.includes('empty')){const now=new Date();now.setHours(9,0,0,0);const base=now.getTime();
const add=async(id,name,t,n,w)=>{await o.runAsync('INSERT INTO sessions(id,name,created_at) VALUES(?,?,?)',[id,name,t]);for(let i=0;i<n;i++){const wide=w&&i%3==1;await o.runAsync('INSERT INTO clips(id,session_id,file_name,started_at,length_ms,width,height,size_bytes,cut_short,saved_at) VALUES(?,?,?,?,?,?,?,?,?,?)',[id+i,id,id+i+'.mp4',t+i*300000,i==n-1?8000:15000,wide?3840:2160,wide?2160:3840,118000000,i==n-1?1:0,i==0?1:null])}};
await add('s1',null,base,12,true);await add('s2','Sunday slow flow with Maya',base-3*864e5,8,false);await add('s3',null,base-20*864e5,6,true)}
set(o)})()},[]);return db?React.createElement(C.Provider,{value:db},children):null}
import {Alert} from 'react-native';
Alert.alert=(t,m,b)=>{if(!b)return window.alert(t+' / '+m);if(window.confirm(t+' / '+m+' ['+b.map(x=>x.text).join('|')+']'))b.at(-1).onPress?.()};
