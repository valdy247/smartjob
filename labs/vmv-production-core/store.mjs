// Single-machine durable staging store, Node >=22.13. Keep database on a persistent volume.
// Only trusted controller code may call dispatch; never expose it to an unauthenticated browser.
import {DatabaseSync} from 'node:sqlite';
import {initial,transition} from './core.mjs';
import {mkdirSync,chmodSync} from 'node:fs';
import {dirname,resolve} from 'node:path';

export class CoreStore {
 constructor(filename){
  if(typeof filename!=='string'||!filename||filename===':memory:')throw Error('persistent database path required');
  this.path=resolve(filename);
  mkdirSync(dirname(this.path),{recursive:true,mode:0o700});
  this.db=new DatabaseSync(this.path);
  chmodSync(this.path,0o600);
  this.db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS core_state (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, body TEXT NOT NULL);');
  this.db.prepare('INSERT OR IGNORE INTO core_state(id,revision,body) VALUES(1,0,?)').run(JSON.stringify(initial()));
 }
 read(){
  const row=this.db.prepare('SELECT revision,body FROM core_state WHERE id=1').get();
  return {revision:row.revision,state:JSON.parse(row.body)};
 }
 dispatch(action,now=Date.now()){
  this.db.exec('BEGIN IMMEDIATE');
  try{
   const {revision,state}=this.read();
   const {state:next,result}=transition(state,action,now);
   const update=this.db.prepare('UPDATE core_state SET revision=revision+1,body=? WHERE id=1 AND revision=?').run(JSON.stringify(next),revision);
   if(update.changes!==1)throw Error('concurrent state change');
   this.db.exec('COMMIT');
   return result;
  }catch(error){this.db.exec('ROLLBACK');throw error;}
 }
 close(){this.db.close();}
}
