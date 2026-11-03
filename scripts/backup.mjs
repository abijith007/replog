import Database from 'better-sqlite3';
import { mkdirSync,existsSync,chmodSync } from 'node:fs';
import { resolve } from 'node:path';
const source=resolve(process.env.DATABASE_PATH??'data/forma.db');
if(!existsSync(source))throw new Error('Database not found. Start Forma and create an account first.');
const dir=resolve(process.env.BACKUP_DIR??'backups');mkdirSync(dir,{recursive:true,mode:0o700});
const destination=resolve(dir,`forma-${new Date().toISOString().replace(/[:.]/g,'-')}.db`);
const db=new Database(source,{readonly:true});
try{await db.backup(destination);chmodSync(destination,0o600);const copy=new Database(destination,{readonly:true});const integrity=copy.pragma('integrity_check',{simple:true});const foreignKeys=copy.pragma('foreign_key_check');copy.close();if(integrity!=='ok'||foreignKeys.length)throw new Error('Backup verification failed.');console.log(`Verified local backup: ${destination}`);}finally{db.close();}
